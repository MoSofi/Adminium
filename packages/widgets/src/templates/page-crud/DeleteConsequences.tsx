// SPDX-License-Identifier: MIT
/**
 * WHAT A DELETE ALSO TOUCHES, in the delete window of a records page and of a
 * record: each table that points at the row, by the name people know it by,
 * with how many of its rows do. A table that points at it twice (who a job is
 * for, who pays for it) says by which column.
 */
import { KeyValueList, KeyValueRow } from '@adminium/ui';

import { useMaybeT } from '../../lib/i18n.js';
import { humanizeName } from '../stored-config.js';
import type { CrudReferenceCount } from './crud-api.js';

/** What a referencing table is called: its own name, else its plain words. */
export function referenceNames(references: readonly CrudReferenceCount[]): string[] {
  const names = references.map((reference) => reference.label ?? humanizeName(reference.table.slice(reference.table.lastIndexOf('.') + 1)));
  return names.map((name, at) =>
    names.filter((other) => other === name).length === 1 ? name : `${name} (${humanizeName(references[at]!.column.replace(/_id$/, ''))})`,
  );
}

export function DeleteConsequences({ references }: { references: readonly CrudReferenceCount[] }) {
  const t = useMaybeT();
  const names = referenceNames(references);
  return (
    <div className="flex flex-col gap-2">
      <span>{t('ui:templates.crud.deleteConsequencesIntro', 'Deleting this row also affects:')}</span>
      <KeyValueList data-part="delete-consequences">
        {references.map((reference, at) => (
          <KeyValueRow key={reference.relationId} label={names[at]} mono wholeValue>
            {t('ui:templates.crud.referenceRows', '{count, plural, one {{n} row} other {{n} rows}}', {
              count: reference.count,
              n: String(reference.count),
            })}
          </KeyValueRow>
        ))}
      </KeyValueList>
    </div>
  );
}
