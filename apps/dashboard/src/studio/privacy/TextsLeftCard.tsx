// SPDX-License-Identifier: MIT
/**
 * "Texts that may be left from removed people", on "A person's data": rows
 * with no details left and a text Adminium had worked out from them, a short
 * name say. A removal before 0.4.20 left such texts, and so does another
 * program that writes a full name and nothing else. Beside them, what an
 * add-on may still hold of somebody removed while it didn't say that its rows
 * hold people. Nothing on the row tells which, so Adminium changes none of them by itself: somebody looks, and
 * empties the chosen ones or says that they are right. The list has room for so
 * many; once they are decided, the next ones are looked for. Not there at all
 * while there is nothing to decide.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Alert, Button, Card, Checkbox, Modal, ModalBody, ModalFooter, ModalHeader } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { t } from '../../i18n/t.js';
import { useAppToasts } from '../../pages/toasts.js';
import { decideTextsLeft, TEXTS_LEFT_QUERY_KEY, textsLeftQuery, type TextsLeftRow } from './privacyApi.js';

const idOf = (row: TextsLeftRow): string => JSON.stringify([row.connectionId, row.table, row.key]);

/** The table by its name, an add-on's with the add-on's before it. */
const tableOf = (row: TextsLeftRow): string => (row.addOn === null ? row.tableLabel : `${row.addOn} · ${row.tableLabel}`);

export function TextsLeftCard(): ReactNode {
  const client = useQueryClient();
  const toasts = useAppToasts();
  const ids = useId();
  const { data } = useQuery(textsLeftQuery());
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (data === undefined || (data.rows.length === 0 && data.more === 0)) return null;
  const { rows } = data;
  const chosen = rows.filter((row) => ticked.has(idOf(row)));
  const none = chosen.length === 0 || data.looking;
  const databases = new Set(rows.map((row) => row.connectionId)).size;
  const hidden = data.total - rows.length + data.more;

  async function decide(action: 'empty' | 'keep'): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const done = await decideTextsLeft(action, chosen);
      const kept = done.kept === 0 ? undefined : t('studio:privacy.textsLeft.kept', '{count, plural, one {# row was} other {# rows were}} left as they are: on hold, changed meanwhile, or refused by the database.', { count: done.kept });
      toasts.push({
        variant: done.kept === 0 ? 'success' : 'warning',
        title: action === 'empty' ? t('studio:privacy.textsLeft.emptied', 'Texts emptied on {count, plural, one {# row} other {# rows}}', { count: done.rows }) : t('studio:privacy.textsLeft.taken', '{count, plural, one {# row} other {# rows}} taken off the list', { count: done.rows }),
        ...(kept === undefined ? {} : { description: kept }),
      });
      setAsking(false);
      setTicked(new Set());
      await client.invalidateQueries({ queryKey: TEXTS_LEFT_QUERY_KEY });
    } catch (failure) {
      const said = failure instanceof ApiError ? failure.message : t('studio:privacy.textsLeft.failed', 'Nothing was changed. Try again.');
      if (action === 'empty') setError(said);
      else toasts.push({ variant: 'error', title: said });
    } finally {
      setBusy(false);
    }
  }

  // Everything on the list is decided, and there were more than it had room for.
  if (rows.length === 0) {
    return (
      <Card padded={false} className="overflow-hidden" data-testid="texts-left">
        <section aria-labelledby={`${ids}-h`} className="p-[var(--card-pad)]">
          <h2 id={`${ids}-h`} className="text-section text-fg">
            {t('studio:privacy.textsLeft.title', 'Texts that may be left from removed people')}
          </h2>
          <p role="status" className="mt-1.5 max-w-[680px] text-body-sm text-fg-muted [text-wrap:pretty]">
            {t('studio:privacy.textsLeft.lookingOn', '{count, plural, one {# more was found.} other {# more were found.}} Adminium is looking for them again and lists them here. This can take an hour.', { count: data.more })}
          </p>
        </section>
      </Card>
    );
  }

  const all = chosen.length === rows.length;
  return (
    <Card padded={false} className="overflow-hidden" data-testid="texts-left">
      <section aria-labelledby={`${ids}-h`}>
        <div className="border-b border-border p-[var(--card-pad)]">
          <h2 id={`${ids}-h`} className="text-section text-fg">
            {t('studio:privacy.textsLeft.title', 'Texts that may be left from removed people')}
          </h2>
          <p className="mt-1.5 max-w-[680px] text-body-sm text-fg-muted [text-wrap:pretty]">
            {t('studio:privacy.textsLeft.sub', 'These rows may still say something about a removed person: a text Adminium worked out from their details, or what an add-on was given with an order. It may also be a customer who was written down with a full name only. Adminium can’t tell, so it changes none of them by itself.')}
          </p>
          {data.looking ? (
            <p role="status" className="mt-1.5 text-body-sm font-semibold text-fg-muted">
              {t('studio:privacy.textsLeft.looking', 'Adminium is looking through a database right now. Come back in a few minutes.')}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-3 border-b border-border px-[var(--card-pad)] py-2.5">
          <Checkbox id={`${ids}-all`} checked={all ? true : chosen.length === 0 ? false : 'indeterminate'} onCheckedChange={() => setTicked(new Set(all ? [] : rows.map(idOf)))} className="relative after:absolute after:-inset-[13px]" />
          <label htmlFor={`${ids}-all`} className="cursor-pointer text-body-sm font-semibold text-fg-muted">
            {t('studio:privacy.textsLeft.all', 'Choose all rows shown')}
          </label>
        </div>
        <ul>
          {rows.map((row, index) => (
            <li key={idOf(row)} className="flex items-start gap-3 border-b border-border px-[var(--card-pad)] py-[var(--row-py,13px)]" data-testid="texts-left-row">
              <Checkbox
                id={`${ids}-${String(index)}`}
                checked={ticked.has(idOf(row))}
                onCheckedChange={(on) => setTicked(new Set(on === true ? [...ticked, idOf(row)] : [...ticked].filter((one) => one !== idOf(row))))}
                aria-describedby={`${ids}-${String(index)}-texts`}
                className="relative mt-0.5 after:absolute after:-inset-[13px]"
              />
              <div className="min-w-0 flex-1">
                <label htmlFor={`${ids}-${String(index)}`} className="cursor-pointer text-[length:var(--cell-fs,13px)] font-bold text-fg [overflow-wrap:anywhere]">
                  {databases > 1
                    ? t('studio:privacy.textsLeft.rowIn', '{table}, row {key} · {database}', { table: tableOf(row), key: row.key, database: row.database })
                    : t('studio:privacy.textsLeft.row', '{table}, row {key}', { table: tableOf(row), key: row.key })}
                </label>
                <dl id={`${ids}-${String(index)}-texts`} className="mt-1 flex flex-col gap-1">
                  {row.texts.map((one) => (
                    <div key={one.column} className="text-body-sm [overflow-wrap:anywhere]">
                      <dt className="inline text-fg-subtle">{one.label}: </dt>
                      <dd className="inline">
                        <bdi className="font-semibold text-fg">{one.text}</bdi>{' '}
                        <span className="text-fg-subtle">{row.whole ? t('studio:privacy.textsLeft.toDelete', '(the row would be deleted)') : one.after === null ? t('studio:privacy.textsLeft.toEmpty', '(would be empty)') : t('studio:privacy.textsLeft.toText', '(would be “{text}”)', { text: one.after })}</span>
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </li>
          ))}
        </ul>
        {hidden > 0 ? (
          <p className="border-b border-border px-[var(--card-pad)] py-2.5 text-body-sm text-fg-muted">
            {data.more > 0
              ? t('studio:privacy.textsLeft.tooMany', '{count, plural, one {# more was found.} other {# more were found.}} The list has no room for them yet: Adminium looks for them again once these are decided.', { count: hidden })
              : t('studio:privacy.textsLeft.next', '{count, plural, one {# more follows} other {# more follow}} once these are decided.', { count: hidden })}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-3 p-[var(--card-pad)]">
          <Button variant="secondary" disabled={none || busy} onClick={() => void decide('keep')} className="font-bold max-sm:min-h-11">
            {t('studio:privacy.textsLeft.keep', 'They are right, take them off the list')}
          </Button>
          <Button variant="outline" iconLeft={<Trash2 />} disabled={none || busy} onClick={() => setAsking(true)} className="border-danger font-bold text-danger hover:bg-danger-soft max-sm:min-h-11">
            {t('studio:privacy.textsLeft.empty', 'Empty the chosen texts…')}
          </Button>
        </div>
      </section>
      {asking ? (
        <Modal open size="md" className="max-w-[480px] rounded-xl leading-[normal]" onOpenChange={(open) => (open || busy ? undefined : setAsking(false))}>
          <ModalHeader title={t('studio:privacy.textsLeft.askTitle', 'Empty the texts on {count, plural, one {# row} other {# rows}}?', { count: chosen.length })} closeLabel={t('studio:privacy.textsLeft.cancel', 'Cancel')} />
          <ModalBody className="flex flex-col gap-3">
            <p className="text-[13px] leading-[1.55] text-fg-muted [text-wrap:pretty]">
              {t('studio:privacy.textsLeft.askBody', 'This can’t be undone. The texts go from the rows and from the activity log. If one of them is a customer’s name, that name is lost.')}
            </p>
            {chosen.some((row) => row.whole) ? <p className="text-[13px] leading-[1.55] text-fg-muted [text-wrap:pretty]">{t('studio:privacy.textsLeft.askWhole', 'A row that would be deleted goes with its photos and files.')}</p> : null}
            {error === null ? null : <Alert tone="danger" title={error} />}
          </ModalBody>
          <ModalFooter className="flex-wrap gap-2">
            <Button autoFocus variant="secondary" size="sm" className="max-sm:min-h-11" disabled={busy} onClick={() => setAsking(false)}>
              {t('studio:privacy.textsLeft.cancel', 'Cancel')}
            </Button>
            <Button variant="destructive" size="sm" className="max-sm:min-h-11" disabled={busy} onClick={() => void decide('empty')}>
              <Trash2 aria-hidden />
              {t('studio:privacy.textsLeft.confirm', 'Empty them for good')}
            </Button>
          </ModalFooter>
        </Modal>
      ) : null}
    </Card>
  );
}
