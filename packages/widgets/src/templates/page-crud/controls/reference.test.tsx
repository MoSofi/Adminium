// SPDX-License-Identifier: AGPL-3.0-only
// @vitest-environment happy-dom
/**
 * The reference picker: what it asks the server for, and what it draws.
 *
 * The settings a field carries decide the REQUEST — the name column and up to
 * two detail columns — so the assertions here are on the call as much as on
 * the rows. A picker that renders the right label from the wrong payload is
 * still pulling whole rows of a table it only needed two columns of.
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { gridColumnSpecSchema, type GridColumnSpecInput } from '../../../families/tables/column-spec.js';
import { fieldForReader, type CrudFormColumnField } from '../../../page-config/index.js';
import { ReferenceControl, initialsOf } from './reference.js';

afterEach(cleanup);

const spec = (input: GridColumnSpecInput) => gridColumnSpecSchema.parse(input);

const DOCTOR = spec({
  name: 'doctor_id',
  label: 'Primary physician',
  logicalType: 'integer',
  fk: { table: 'public.providers', column: 'id', display: 'full_name' },
});

const ROWS = [
  { value: '1', label: 'Amara Osei', detail: 'Internal medicine · Bldg 2' },
  { value: '2', label: 'Ben Halloran', detail: 'Family practice · Bldg 1' },
];

function renderPicker(options: {
  field?: CrudFormColumnField | undefined;
  value?: unknown;
  lookup?: ReturnType<typeof vi.fn>;
  siblings?: Record<string, unknown>;
} = {}) {
  const lookup = options.lookup ?? vi.fn().mockResolvedValue(ROWS);
  const onChange = vi.fn();
  const picker = (siblings: Record<string, unknown> | undefined) => (
    <ReferenceControl
      column={DOCTOR}
      {...(options.field === undefined ? {} : { field: fieldForReader(options.field, 'en-US') })}
      value={options.value ?? null}
      onChange={onChange}
      options={[]}
      mode="create"
      lookup={lookup as never}
      aria-label="Primary physician"
      {...(siblings === undefined ? {} : { siblings })}
    />
  );
  const { rerender } = render(picker(options.siblings));
  return { lookup, onChange, user: userEvent.setup(), rerender: (siblings: Record<string, unknown>) => rerender(picker(siblings)) };
}

describe('the reference picker', () => {
  it('asks for the columns the field names, and nothing else', async () => {
    const field: CrudFormColumnField = {
      column: 'doctor_id',
      reference: { name: 'full_name', detail: ['speciality', 'building'], avatar: true },
    };
    const { lookup } = renderPicker({ field });
    await waitFor(() => expect(lookup).toHaveBeenCalled());
    expect(lookup.mock.calls[0]).toEqual([
      { table: 'public.providers', column: 'id', display: 'full_name' },
      '',
      { name: 'full_name', detail: ['speciality', 'building'] },
    ]);
  });

  it('sends no settings when the field carries none — the display column alone', async () => {
    const { lookup } = renderPicker();
    await waitFor(() => expect(lookup).toHaveBeenCalled());
    expect(lookup.mock.calls[0]?.[2]).toBeUndefined();
  });

  it('draws the name, the detail line and the avatar the field asked for', async () => {
    const field: CrudFormColumnField = { column: 'doctor_id', reference: { avatar: true } };
    const { user } = renderPicker({ field });
    await user.click(screen.getByRole('combobox'));
    expect(await screen.findByText('Amara Osei')).toBeTruthy();
    expect(screen.getByText('Internal medicine · Bldg 2')).toBeTruthy();
    // Initials, not a photo: the target's rows carry no image and a coloured
    // circle with two letters is what the comp draws.
    expect(screen.getByText('AO')).toBeTruthy();
  });

  it('keeps a value the search no longer returns, as its raw key', async () => {
    const { user } = renderPicker({ value: 99 });
    await user.click(screen.getByRole('combobox'));
    // The row was deleted, or it is past the first twenty. Dropping it would
    // blank a value nobody touched the moment anything else was saved.
    expect(await screen.findByRole('option', { name: /99/ })).toBeTruthy();
  });

  it("names an edit's own value by its label when the first page of choices does not hold it", async () => {
    const lookup = vi.fn().mockImplementation(async (_fk: unknown, _query: string, fields?: { where?: { column: string; value: string } }) =>
      fields?.where?.column === 'id' && fields.where.value === '23' ? [{ value: '23', label: 'Cara Moss', detail: 'Paediatrics · Bldg 3' }] : ROWS,
    );
    const { user } = renderPicker({ lookup, value: 23 });
    await waitFor(() => expect(lookup.mock.calls.some((call) => (call[2] as { where?: unknown } | undefined)?.where !== undefined)).toBe(true));
    expect(lookup.mock.calls.find((call) => (call[2] as { where?: unknown } | undefined)?.where !== undefined)?.[2]).toEqual({ where: { column: 'id', value: '23' } });
    await user.click(screen.getByRole('combobox'));
    expect(await screen.findByRole('option', { name: /Cara Moss/ })).toBeTruthy();
    expect(screen.queryByRole('option', { name: /^23$/ })).toBeNull();
  });

  it('offers only the rows of the value another field of the form holds, and all of them while it is empty', async () => {
    const field: CrudFormColumnField = { column: 'doctor_id', reference: { scope: { field: 'clinic_id', column: 'clinic_id' } } };
    const lookup = vi.fn().mockImplementation(async (_fk: unknown, _query: string, fields?: { where?: { column: string; value: string } }) =>
      fields?.where?.value === '4' ? [ROWS[1]] : ROWS,
    );
    const { user, rerender } = renderPicker({ field, lookup, siblings: { clinic_id: null } });
    await waitFor(() => expect(lookup).toHaveBeenCalledTimes(1));
    expect(lookup.mock.calls[0]?.[2]).toBeUndefined();
    rerender({ clinic_id: 4 });
    await waitFor(() => expect(lookup).toHaveBeenCalledTimes(2));
    expect(lookup.mock.calls[1]?.[2]).toEqual({ where: { column: 'clinic_id', value: '4' } });
    await user.click(screen.getByRole('combobox'));
    expect(await screen.findByRole('option', { name: /Ben Halloran/ })).toBeTruthy();
    expect(screen.queryByRole('option', { name: /Amara Osei/ })).toBeNull();
  });

  it('disables itself, with the reason, when the target cannot be read', async () => {
    const lookup = vi.fn().mockRejectedValue(Object.assign(new Error('nope'), { status: 403 }));
    renderPicker({ lookup, value: 7 });
    // F16: an empty picker would say "there is nothing to choose", which is a
    // different and untrue statement.
    expect(await screen.findByText(/cannot read public\.providers/)).toBeTruthy();
    expect((screen.getByDisplayValue('7') as HTMLInputElement).disabled).toBe(true);
  });

  it('shows what the server found for the words typed, though its label does not hold them, and asks once', async () => {
    // An order found by its number, shown by its customer's name: the server matched it, so it is listed.
    const found = [{ value: '5', label: 'Iris P.', detail: 'Walnut coasters' }];
    const lookup = vi.fn().mockImplementation(async (_fk: unknown, query: string) => (query === '' ? ROWS : query === 'BR-2276' ? found : []));
    const { user } = renderPicker({ lookup });
    await waitFor(() => expect(lookup).toHaveBeenCalledTimes(1));
    await user.type(screen.getByRole('combobox'), 'BR-2276');
    expect(await screen.findByRole('option', { name: /Iris P\./ })).toBeTruthy();
    expect(screen.queryByText('No matches')).toBeNull();
    // The answer drawn does not set off the same search again.
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(lookup.mock.calls.filter((call) => call[1] === 'BR-2276')).toHaveLength(1);
  });

  it('narrows the rows on hand by their detail line too, before the server answers', async () => {
    const lookup = vi.fn().mockImplementation(async (_fk: unknown, query: string) => (query === '' ? ROWS : new Promise(() => undefined)));
    const { user } = renderPicker({ lookup });
    await waitFor(() => expect(lookup).toHaveBeenCalledTimes(1));
    await user.type(screen.getByRole('combobox'), 'family');
    expect(await screen.findByRole('option', { name: /Ben Halloran/ })).toBeTruthy();
    expect(screen.queryByRole('option', { name: /Amara Osei/ })).toBeNull();
  });

  it('asks nothing once the field is gone, though a search was waiting for its pause', async () => {
    const lookup = vi.fn().mockResolvedValue(ROWS);
    const { user } = renderPicker({ lookup });
    await waitFor(() => expect(lookup).toHaveBeenCalledTimes(1));
    await user.type(screen.getByRole('combobox'), 'ben');
    cleanup();
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(lookup.mock.calls.filter((call) => call[1] === 'ben')).toHaveLength(0);
  });

  it('keeps working when a search simply fails', async () => {
    const lookup = vi.fn().mockRejectedValue(new Error('network'));
    renderPicker({ lookup });
    await waitFor(() => expect(lookup).toHaveBeenCalled());
    // A dropped request is not a refusal: the field stays usable.
    expect((screen.getByRole('combobox') as HTMLInputElement).disabled).toBe(false);
  });
});

describe('initials', () => {
  it('takes the first letter of the first two words, and copes with one', () => {
    expect(initialsOf('Amara Osei')).toBe('AO');
    expect(initialsOf('Northwind Mutual Insurance')).toBe('NM');
    expect(initialsOf('acme')).toBe('A');
    expect(initialsOf('   ')).toBe('?');
  });
});
