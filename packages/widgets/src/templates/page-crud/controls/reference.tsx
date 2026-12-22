// SPDX-License-Identifier: MIT
/**
 * The reference picker, and the two read-only shapes.
 *
 * ─── What the field shows is the FIELD's decision ──────────────────────────
 *
 * Per field: which column is the NAME, up to two DETAIL columns joined by
 * " · ", and whether the row carries an avatar. The settings decide the
 * REQUEST as well as the row: the picker asks the list route for those columns
 * and no others, so a search no longer pulls whole rows — masked columns
 * included — to render one label.
 *
 * ─── Why this is the product's combobox and not a second picker ────────────
 *
 * The comp draws a button carrying the chosen row's avatar and name, which
 * opens a panel with its own search row. `Combobox` draws the same panel —
 * leading slot, name, detail line, tick, "No matches" — and its trigger is the
 * search field itself, which is the one departure: typing starts in the field
 * rather than in the panel. That buys the whole ARIA 1.2 combobox pattern
 * (`aria-activedescendant`, ↑/↓/↵/Esc) and the scroll-lock bypass that makes a
 * list scroll inside a dialog, both already tested. Building a second picker to
 * move the search box up by one row would have meant owning that twice.
 *
 * ─── A target the caller cannot read ───────────────────────────────────────
 *
 * The lookup answers 403 and the field goes DISABLED with the reason naming the
 * table. The alternative — an empty picker — says "there is nothing to
 * choose", which is a different and untrue statement.
 */
import { Combobox, MonoText } from '@adminium/ui';
import type { ComboboxOption } from '@adminium/ui';
import { useMaybeT } from '../../../lib/i18n.js';
import { useEffect, useMemo, useRef, useState } from 'react';

import type { CrudApi, CrudLookupFields, CrudLookupOption } from '../crud-api.js';
import type { CrudFormColumnField } from '../../../page-config/index.js';
import type { GridColumnSpec } from '../../../families/tables/column-spec.js';
import { usePeopleSource, type PeopleSource } from '../../../families/forms/people-source.js';
import { usePersonName, usePersonNames, type PersonNames } from '../../../families/forms/person-names.js';
import type { ControlProps } from './types.js';

/** The debounce on the server-side search, unchanged from the old field. */
export const FK_LOOKUP_DEBOUNCE_MS = 200;

/**
 * The lookup spec, carrying the referenced table's display column when
 * generation stamped one. Without it the client has to guess a label from the
 * row's keys, which is wrong for any table whose display column is not in the
 * guess list.
 */
export function lookupFk(fk: NonNullable<GridColumnSpec['fk']>): { table: string; column: string; display?: string } {
  return { table: fk.table, column: fk.column, ...(fk.display === undefined ? {} : { display: fk.display }) };
}

/** The reference settings a field carries, as the lookup wants them. */
function lookupFields(reference: CrudFormColumnField['reference']): CrudLookupFields | undefined {
  if (reference === undefined) return undefined;
  const fields: CrudLookupFields = {};
  if (reference.name !== undefined) fields.name = reference.name;
  if (reference.detail !== undefined && reference.detail.length > 0) fields.detail = reference.detail;
  return Object.keys(fields).length === 0 ? undefined : fields;
}

/** The initials a row's avatar shows: the first letter of its first two words. */
export function initialsOf(label: string): string {
  const words = label.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  return words.map((word) => [...word][0]?.toUpperCase() ?? '').join('') || '?';
}

/** HTTP 403 from the transport, whatever transport it is. */
function isForbidden(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { status?: unknown }).status === 403;
}

function FkField({
  column,
  field,
  value,
  lookup,
  onChange,
  id,
  label,
  siblings,
  emptyText,
}: {
  column: GridColumnSpec;
  field?: CrudFormColumnField | undefined;
  value: unknown;
  lookup: NonNullable<CrudApi['lookup']>;
  onChange: (next: unknown) => void;
  /** A name when there is no visible label — a cell in a line-items table. */
  label?: string | undefined;
  id?: string | undefined;
  /** The form's other values, for a picker narrowed by one of them. */
  siblings?: Readonly<Record<string, unknown>> | undefined;
  /** What the list says when nothing matches, where "No matches" is not the whole of it. */
  emptyText?: string | undefined;
}) {
  const t = useMaybeT();
  const fk = column.fk as NonNullable<GridColumnSpec['fk']>;
  const reference = field?.reference;
  // Narrowed by another field of the form while that field has a value: the order line among the chosen order's.
  const scopeValue = reference?.scope === undefined ? undefined : siblings?.[reference.scope.field];
  const scoped = reference?.scope !== undefined && scopeValue !== null && scopeValue !== undefined && String(scopeValue) !== '' ? { column: reference.scope.column, value: String(scopeValue) } : undefined;
  const plain = lookupFields(reference);
  const fields = scoped === undefined ? plain : { ...plain, where: scoped };
  const withAvatar = reference?.avatar === true;
  const [options, setOptions] = useState<CrudLookupOption[]>([]);
  /** The words the options on hand are the server's answer to: its matches stand, whatever their label says. */
  const [answered, setAnswered] = useState('');
  const [forbidden, setForbidden] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The query the last search was set off for. */
  const asked = useRef('');

  const search = (query: string, onLoaded: (loaded: CrudLookupOption[]) => void): void => {
    void lookup(lookupFk(fk), query, fields).then(onLoaded, (error: unknown) => {
      // Only a refusal disables the field. A dropped request is a dropped
      // request: the picker keeps whatever it has and the next keystroke tries
      // again, which is what it did before this existed.
      if (isForbidden(error)) setForbidden(true);
    });
  };

  // A search still waiting for its pause is dropped with the field: nothing is asked for a form that has closed.
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  // Initial option load (empty query → first page of choices).
  useEffect(() => {
    let alive = true;
    search('', (loaded) => {
      if (alive) setOptions(loaded);
    });
    return () => {
      alive = false;
    };
    // `search` is rebuilt every render; what it READS is in this list.
  }, [lookup, fk.table, fk.column, fk.display, fields?.name, fields?.detail?.join(','), scoped?.column, scoped?.value]);

  const current = value === null || value === undefined ? null : String(value);

  /*
   * The record's own value, when the first page of choices does not hold it
   * (an edit of the 23rd order): read on its own, by its key, for its label,
   * so an edit shows "BR-2291" where a new row would, and never the raw key
   * while the row can be read.
   */
  const [own, setOwn] = useState<CrudLookupOption | null>(null);
  const missing = current !== null && current !== '' && !options.some((option) => option.value === current) && own?.value !== current;
  useEffect(() => {
    if (!missing || current === null) return undefined;
    let alive = true;
    void lookup(lookupFk(fk), '', { ...plain, where: { column: fk.column, value: current } }).then(
      (loaded) => {
        const found = loaded.find((option) => option.value === current);
        if (alive && found !== undefined) setOwn(found);
      },
      // Not readable, or gone: the raw key stays, as before.
      () => undefined,
    );
    return () => {
      alive = false;
    };
    // `plain` is rebuilt every render; what it READS is in this list.
  }, [missing, current, lookup, fk.table, fk.column, fk.display, plain?.name, plain?.detail?.join(',')]);

  const comboboxOptions: ComboboxOption[] = useMemo(() => {
    const rows = options.map((option) => {
      // The detail line the field asked for, else whatever the host described.
      const description = option.detail ?? option.description;
      return {
        value: option.value,
        label: option.label,
        ...(description === undefined || description === '' ? {} : { description }),
        ...(withAvatar ? { leading: <Initials label={option.label} /> } : {}),
      };
    });
    /*
     * A value the search does not return is still THIS record's value — a row
     * the target no longer has, or one past the first twenty. Showing its raw
     * key keeps the field honest; dropping it would blank a value nobody
     * touched the moment anything else was saved.
     */
    if (current !== null && current !== '' && !rows.some((row) => row.value === current)) {
      const known = own?.value === current ? own : null;
      const description = known === null ? undefined : (known.detail ?? known.description);
      rows.unshift({
        value: current,
        label: known?.label ?? current,
        ...(description === undefined || description === '' ? {} : { description }),
        ...(withAvatar && known !== null ? { leading: <Initials label={known.label} /> } : {}),
      });
    }
    return rows;
  }, [options, current, withAvatar, own]);

  if (forbidden) {
    return (
      <div className="flex flex-col gap-1">
        <input
          {...(id === undefined ? {} : { id })}
          disabled
          readOnly
          className="h-[34px] w-full rounded-md border border-border bg-surface-2 px-3 font-mono text-[13px] text-fg-muted"
          value={current ?? ''}
        />
        <p className="text-caption text-fg-subtle">
          {t('ui:formDialog.reference.noAccess', 'You cannot read {table}, so this cannot be changed here.', {
            table: fk.table,
          })}
        </p>
      </div>
    );
  }

  return (
    <Combobox
      {...(id === undefined ? {} : { id })}
      {...(label === undefined ? {} : { 'aria-label': label })}
      options={comboboxOptions}
      value={current}
      onValueChange={(next) => onChange(next)}
      emptyText={emptyText ?? t('ui:combobox.noMatches', 'No matches')}
      placeholder={t('ui:templates.crud.searchPlaceholder', 'Search {table}…', { table: fk.label ?? fk.table })}
      /*
       * Debounced server-side search, which matches every text column of the
       * target (an order's number, its customer's name). Until it answers, the
       * options on hand are narrowed here by what they show; once it has, its
       * rows stand as they are: narrowed by the label again, an order found
       * by its number but shown by another column was dropped, and the picker
       * said "No matches" for a row the server had found.
       */
      filter={(option, query) => {
        const wanted = query.trim().toLowerCase();
        // Asked once a query, a pause after the last key: not again each time its answer draws the list.
        if (wanted !== asked.current) {
          asked.current = wanted;
          if (timer.current !== null) clearTimeout(timer.current);
          timer.current = setTimeout(() => {
            search(query, (loaded) => {
              setOptions(loaded);
              setAnswered(wanted);
            });
          }, FK_LOOKUP_DEBOUNCE_MS);
        }
        if (wanted === answered) return true;
        return option.label.toLowerCase().includes(wanted) || (option.description ?? '').toLowerCase().includes(wanted);
      }}
    />
  );
}

/** The comp's 26px gradient circle with the row's initials (212–223). */
function Initials({ label }: { label: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-[26px] shrink-0 items-center justify-center rounded-full bg-accent-soft text-[10px] font-semibold text-accent"
    >
      {initialsOf(label)}
    </span>
  );
}

/** Where a person's id points, as the picker asks for it: no table of the page's database. */
const PEOPLE = { table: 'people', column: 'id' } as const;

/**
 * A column that holds a person who signs in here: found by name, saved as
 * their id. The people are the host's to answer (`PeopleSourceProvider`), as
 * no table of the database holds them; an edit names the record's own person
 * by their id, whoever they are now.
 */
function PersonField({ source, names, ...props }: ControlProps & { source: PeopleSource; names: PersonNames | null }) {
  const t = useMaybeT();
  const current = props.value === null || props.value === undefined ? '' : String(props.value);
  // The record's own person, named even when they are not among those offered.
  const own = usePersonName(current);
  const lookup = useMemo<NonNullable<CrudApi['lookup']>>(
    () => async (_target, query, fields) => {
      if (fields?.where !== undefined) {
        const id = String(fields.where.value);
        const name = names?.get(id);
        return typeof name === 'string' ? [{ value: id, label: name }] : [];
      }
      return (await source(query)).map((person) => ({ value: person.id, label: person.name }));
    },
    // Asked again once the own name is known.
    [source, names, own],
  );
  return (
    <FkField
      column={{ ...props.column, fk: { ...PEOPLE, label: t('ui:formDialog.person.people', 'people') } }}
      value={props.value}
      lookup={lookup}
      onChange={(next) => props.onChange(next)}
      emptyText={t('ui:formDialog.person.none', 'Nobody by that name signs in here. Someone you invited appears once they accept.')}
      {...(props.id === undefined ? {} : { id: props.id })}
      {...(props['aria-label'] === undefined ? {} : { label: props['aria-label'] })}
    />
  );
}

export function ReferenceControl(props: ControlProps) {
  const lookup = props.lookup;
  const people = usePeopleSource();
  const names = usePersonNames();
  if (props.column.person === true && props.column.fk === undefined && people !== null) return <PersonField {...props} source={people} names={names} />;
  if (lookup === undefined || props.column.fk === undefined) {
    // No transport, no picker: the raw key, which is what the field has always
    // degraded to rather than pretending to offer a search it cannot run.
    return (
      <input
        {...(props.id === undefined ? {} : { id: props.id })}
        {...(props['aria-label'] === undefined ? {} : { 'aria-label': props['aria-label'] })}
        className="h-[34px] w-full rounded-md border border-border-strong bg-surface-2 px-3 font-mono text-[13px] text-fg"
        value={props.value === null || props.value === undefined ? '' : String(props.value)}
        onChange={(event) => props.onChange(event.target.value)}
      />
    );
  }
  return (
    <FkField
      column={props.column}
      {...(props.field === undefined ? {} : { field: props.field })}
      value={props.value}
      lookup={lookup}
      onChange={(next) => props.onChange(next)}
      {...(props.id === undefined ? {} : { id: props.id })}
      {...(props['aria-label'] === undefined ? {} : { label: props['aria-label'] })}
      {...(props.siblings === undefined ? {} : { siblings: props.siblings })}
    />
  );
}

/**
 * A column the database computes: shown, never sent (comp — the mono value
 * with no chrome). The form keeps drawing it so an edit dialog can say what the
 * row holds, and the submit path skips it.
 */
export function ReadonlyControl(props: ControlProps) {
  const text =
    props.value === null || props.value === undefined
      ? '—'
      : typeof props.value === 'object'
        ? JSON.stringify(props.value)
        : String(props.value);
  return (
    <MonoText {...(props.id === undefined ? {} : { id: props.id })} className="text-body-sm text-fg-muted">
      {text === '' ? '—' : text}
    </MonoText>
  );
}
