// SPDX-License-Identifier: MIT
/**
 * An update's "Fewer roles read these tables" card: the tables an add-on's
 * new version keeps from every role that does not name them, and the roles
 * in use that reach them today, with what each loses. A version that no
 * longer keeps a table has a card of its own, with the roles that reach it
 * from then on.
 *
 * Nothing to tick: the list stands above the button, and pressing it is the
 * word that this list was seen (its mark goes with the update).
 */
import { MonoText } from '@adminium/ui';
import { Lock, LockOpen } from 'lucide-react';

import { t } from '../../i18n/t.js';
import type { TableClosedRow } from './appsApi.js';

/** What a role loses of a table, in words: reading is what most lose, and is named first. */
function lossOf(actions: readonly string[]): string {
  const writes = actions.some((action) => action === 'create' || action === 'update' || action === 'delete' || action === 'import');
  if (!writes) return t('studio:tablesClosed.reads', 'no longer reads it');
  if (!actions.includes('read')) return t('studio:tablesClosed.writes', 'no longer changes it');
  return t('studio:tablesClosed.both', 'no longer reads or changes it');
}

/** What a role gains of a table no longer kept from it. */
function gainOf(actions: readonly string[]): string {
  const writes = actions.some((action) => action === 'create' || action === 'update' || action === 'delete' || action === 'import');
  return writes ? t('studio:tablesClosed.gainsBoth', 'reads and changes it') : t('studio:tablesClosed.gainsReads', 'reads it');
}

function TableList({ rows, words }: { rows: readonly TableClosedRow[]; words: (actions: readonly string[]) => string }) {
  return (
    <ul className="flex flex-col gap-[9px]">
      {rows.map((row) => (
        <li key={`${row.addOn}/${row.table}`} className="text-[12.5px] leading-[1.45]" data-table={row.name}>
          <MonoText className="font-bold">{row.name}</MonoText> <span className="text-fg-subtle">{row.addOnName}</span>
          <ul className="mt-1 flex flex-col gap-[3px]">
            {row.roles.map((role) => (
              <li key={role.id} className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-semibold">{role.name}</span>
                <span className="text-fg-muted">{words(role.actions)}</span>
                <span className="text-fg-subtle">
                  {[
                    ...(role.people === 0 ? [] : [t('studio:tablesClosed.people', '{count, plural, one {# person} other {# people}}', { count: role.people })]),
                    ...(role.keys === 0 ? [] : [t('studio:tablesClosed.keys', '{count, plural, one {# API key} other {# API keys}}', { count: role.keys })]),
                  ].join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

export function TablesClosedCard({ rows }: { rows: readonly TableClosedRow[] }) {
  const closes = rows.filter((row) => row.opens !== true);
  const opens = rows.filter((row) => row.opens === true);
  return (
    <>
      {closes.length === 0 ? null : (
        <section className="rounded-[14px] border border-warn/30 bg-warn-soft p-[18px]" data-testid="update-tables-closed">
          <h3 className="mb-[11px] flex items-center gap-[9px]">
            <Lock aria-hidden className="size-4 text-warn" />
            <span className="text-[13.5px] font-extrabold tracking-[-0.01em]">{t('studio:tablesClosed.title', 'Fewer roles read these tables')}</span>
          </h3>
          <p className="mb-2.5 text-[12.5px] leading-[1.5] text-fg-muted">
            {t(
              'studio:tablesClosed.intro',
              'From this version on, only a role that names a table below reaches it. A role that may use every table no longer does. If its people still need one, give it to a role of theirs under Roles & permissions.',
            )}
          </p>
          <TableList rows={closes} words={lossOf} />
        </section>
      )}
      {opens.length === 0 ? null : (
        <section className="rounded-[14px] border border-warn/30 bg-warn-soft p-[18px]" data-testid="update-tables-opened">
          <h3 className="mb-[11px] flex items-center gap-[9px]">
            <LockOpen aria-hidden className="size-4 text-warn" />
            <span className="text-[13.5px] font-extrabold tracking-[-0.01em]">{t('studio:tablesClosed.openTitle', 'More roles read these tables')}</span>
          </h3>
          <p className="mb-2.5 text-[12.5px] leading-[1.5] text-fg-muted">
            {t('studio:tablesClosed.openIntro', 'Until now only a role that names a table below reached it. From this version on, every role that may use all tables does.')}
          </p>
          <TableList rows={opens} words={gainOf} />
        </section>
      )}
    </>
  );
}
