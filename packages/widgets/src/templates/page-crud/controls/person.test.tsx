// SPDX-License-Identifier: MIT
// @vitest-environment happy-dom
/**
 * A column that holds a person who signs in here: found by name in a form and
 * saved as their id, shown by name in a list. Their id is shown nowhere, so a
 * box to type it into would be one nobody can fill in.
 */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CellValue } from '../../../families/tables/cells.js';
import { gridColumnSpecSchema } from '../../../families/tables/column-spec.js';
import { PeopleSourceProvider } from '../../../families/forms/people-source.js';
import { controlFor, legalControls } from '../../../page-config/index.js';
import { ReferenceControl } from './reference.js';

afterEach(cleanup);

const STAFF = gridColumnSpecSchema.parse({ name: 'user_id', label: 'Staff member', logicalType: 'varchar', person: true });
const MIA = { id: 'usr_mia', name: 'Mia Schulz' };
const ANNA = { id: 'usr_anna', name: 'Anna Petersen' };

function mount(value: string | null) {
  const search = vi.fn(async (query: string) => [ANNA, MIA].filter((person) => person.name.toLowerCase().includes(query.toLowerCase())));
  const load = vi.fn(async (ids: string[]) => [ANNA, MIA, { id: 'usr_gone', name: 'Gone Away' }].filter((person) => ids.includes(person.id)));
  const source = (query: string, ids?: readonly string[]) => (ids === undefined ? search(query) : load([...ids]));
  const onChange = vi.fn();
  function Field() {
    const [now, setNow] = useState<unknown>(value);
    return <ReferenceControl column={STAFF} value={now} onChange={(next) => (onChange(next), setNow(next))} options={[]} mode="edit" aria-label="Staff member" />;
  }
  render(
    <PeopleSourceProvider value={source}>
      <Field />
    </PeopleSourceProvider>,
  );
  return { search, load, onChange, box: () => screen.getByRole('combobox') as HTMLInputElement, user: userEvent.setup() };
}

describe('a person, in a form', () => {
  it('is what a form offers for such a column, and an id may still be typed where a page says so', () => {
    expect(controlFor({ name: 'user_id', logicalType: 'varchar', person: true })).toBe('reference');
    expect(legalControls({ name: 'user_id', logicalType: 'varchar', person: true })).toContain('text');
    expect(controlFor({ name: 'user_id', logicalType: 'varchar' })).toBe('text');
  });

  it('is found by name and saved as their id', async () => {
    const { box, user, onChange, search } = mount(null);
    await user.click(box());
    await user.type(box(), 'mia');
    await waitFor(() => expect(search).toHaveBeenCalledWith('mia'));
    await user.click(await screen.findByRole('option', { name: /Mia Schulz/ }));
    expect(onChange).toHaveBeenCalledWith('usr_mia');
    expect(box().value).toBe('Mia Schulz');
  });

  it('names the record’s own person, even one who is not offered any more', async () => {
    const { box } = mount('usr_gone');
    await waitFor(() => expect(box().value).toBe('Gone Away'));
  });

  it('says why nobody is found: someone invited is not here yet', async () => {
    const { box, user } = mount(null);
    await user.click(box());
    await user.type(box(), 'zoe');
    expect(await screen.findByText(/Someone you invited appears once they accept/)).toBeTruthy();
  });

  it('is a plain box where the host names nobody', () => {
    render(<ReferenceControl column={STAFF} value="usr_mia" onChange={() => undefined} options={[]} mode="edit" aria-label="Staff member" />);
    expect((screen.getByLabelText('Staff member') as HTMLInputElement).value).toBe('usr_mia');
  });
});

describe('a person, in a list', () => {
  it('is shown by name, a whole page asked for once, and an id nobody has stays as it is', async () => {
    const load = vi.fn(async (ids: string[]) => [ANNA, MIA].filter((person) => ids.includes(person.id)));
    const source = (_query: string, ids: readonly string[] = []) => load([...ids]);
    render(
      <PeopleSourceProvider value={source}>
        {['usr_mia', 'usr_anna', 'usr_mia', 'usr_nobody', null].map((id, n) => (
          <CellValue key={String(n)} column={STAFF} row={{ user_id: id }} />
        ))}
      </PeopleSourceProvider>,
    );
    expect(await screen.findAllByText('Mia Schulz')).toHaveLength(2);
    expect(screen.getByText('Anna Petersen')).toBeTruthy();
    expect(screen.getByText('usr_nobody')).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith(['usr_mia', 'usr_anna', 'usr_nobody']);
  });

  it('keeps the id on screen when the names could not be read, and asks again for the next list', async () => {
    const load = vi.fn<(ids: string[]) => Promise<{ id: string; name: string }[]>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue([MIA]);
    const source = (_query: string, ids: readonly string[] = []) => load([...ids]);
    const cell = (
      <PeopleSourceProvider value={source}>
        <CellValue column={STAFF} row={{ user_id: 'usr_mia' }} />
      </PeopleSourceProvider>
    );
    render(cell);
    await act(async () => undefined);
    expect(screen.getByText('usr_mia')).toBeTruthy();
    cleanup();
    render(cell);
    expect(await screen.findByText('Mia Schulz')).toBeTruthy();
  });

  it('is masked like any other value the reader may not see', () => {
    const load = vi.fn(async () => [MIA]);
    render(
      <PeopleSourceProvider value={load}>
        <CellValue column={{ ...STAFF, pii: true }} row={{ user_id: 'usr_mia' }} />
      </PeopleSourceProvider>,
    );
    expect(screen.queryByText('Mia Schulz')).toBeNull();
    expect(load).not.toHaveBeenCalled();
  });
});
