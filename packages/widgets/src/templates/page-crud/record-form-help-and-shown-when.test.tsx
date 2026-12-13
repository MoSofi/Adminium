// SPDX-License-Identifier: AGPL-3.0-only
// @vitest-environment happy-dom
/**
 * A field's help in the reader's language, and a field shown only while
 * another field holds a value.
 *
 * An order made at the desk carries a tick, "Told about the review e-mail",
 * with the line staff read out under it: in the reader's own language, and
 * only while the order's channel says "desk". An order made online shows no
 * tick, and its value stays as it was.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { fieldForReader, helpFor, parseCrudForm, shownWhen } from '../../page-config/index.js';
import { gridColumnSpecSchema } from '../../families/tables/column-spec.js';
import { RecordForm } from './RecordForm.js';

afterEach(cleanup);

const SAY = { 'en-US': 'Read out: we will e-mail you once to ask for a review.', 'de-DE': 'Vorlesen: Wir bitten Sie einmal per E-Mail um eine Bewertung.', 'zh-TW': '請唸出：我們會寄一封電子郵件請您評價。' };

describe('help in the reader\'s language', () => {
  it('takes the reader\'s language, then its other country, then en-US, then the first', () => {
    expect(helpFor(SAY, 'de-DE')).toBe(SAY['de-DE']);
    expect(helpFor(SAY, 'de-AT')).toBe(SAY['de-DE']);
    expect(helpFor(SAY, 'zh-TW')).toBe(SAY['zh-TW']);
    expect(helpFor(SAY, 'fr-FR')).toBe(SAY['en-US']);
    expect(helpFor(SAY, undefined)).toBe(SAY['en-US']);
    expect(helpFor({ 'da-DK': 'Læs op' }, 'fr-FR')).toBe('Læs op');
    expect(helpFor('One text', 'de-DE')).toBe('One text');
    expect(helpFor(undefined, 'de-DE')).toBeUndefined();
    expect(fieldForReader({ column: 'told', help: SAY }, 'de-DE')).toEqual({ column: 'told', help: SAY['de-DE'] });
    expect(fieldForReader({ column: 'told' }, 'de-DE')).toEqual({ column: 'told' });
  });

  it('is one text or one to sixteen languages of short lines, each tagged', () => {
    const form = (help: unknown) => parseCrudForm({ form: { v: 2, sections: [{ id: 's', fields: [{ column: 'told', help }] }] } });
    expect(form(SAY)).not.toBeNull();
    expect(form('Read out')).not.toBeNull();
    expect(form({})).toBeNull();
    expect(form({ de: 'Vorlesen' })).toBeNull();
    expect(form({ 'en-US': 'x'.repeat(201) })).toBeNull();
  });
});

describe('a field shown only while another holds a value', () => {
  it('reads a choice by its text and a yes or no as the form holds it', () => {
    expect(shownWhen(undefined, {})).toBe(true);
    expect(shownWhen({ field: 'channel', in: ['desk'] }, { channel: 'desk' })).toBe(true);
    expect(shownWhen({ field: 'channel', in: ['desk'] }, { channel: 'online' })).toBe(false);
    expect(shownWhen({ field: 'channel', in: ['desk'] }, {})).toBe(false);
    expect(shownWhen({ field: 'qty', in: [2] }, { qty: '2' })).toBe(true);
    for (const yes of [true, 1, '1', 'true']) expect(shownWhen({ field: 'paid', in: [true] }, { paid: yes })).toBe(true);
    for (const no of [false, 0, '0', 'false', undefined, null]) expect(shownWhen({ field: 'paid', in: [false] }, { paid: no })).toBe(true);
    expect(shownWhen({ field: 'paid', in: [true] }, { paid: null })).toBe(false);
  });

  const COLUMNS = [
    gridColumnSpecSchema.parse({ name: 'id', label: 'ID', primaryKey: true, hasDefault: true, nullable: false }),
    gridColumnSpecSchema.parse({ name: 'channel', label: 'Made', logicalType: 'enum', enumValues: ['online', 'desk'] }),
    gridColumnSpecSchema.parse({ name: 'told_reviews', label: 'Told about the review e-mail', logicalType: 'boolean' }),
  ];
  const DOCUMENT = parseCrudForm({
    form: {
      v: 2,
      sections: [
        {
          id: 'main',
          fields: [
            { column: 'channel', control: 'segmented' },
            { column: 'told_reviews', control: 'toggle-row', help: SAY, showWhen: { field: 'channel', in: ['desk'] } },
          ],
        },
      ],
    },
  })!;
  const draw = (channel: string, locale?: string) =>
    render(
      <RecordForm
        columns={COLUMNS}
        document={DOCUMENT}
        initialValues={{ channel }}
        mode="create"
        lookup={vi.fn().mockResolvedValue([]) as never}
        onSubmit={vi.fn()}
        formId="shown-when-form"
        {...(locale === undefined ? {} : { locale })}
      />,
    );

  it('shows the tick and its line in the reader\'s language on a desk order, and nothing on an online one', () => {
    draw('desk', 'de-DE');
    expect(screen.getByRole('switch', { name: /Told about the review e-mail/ })).toBeTruthy();
    expect(screen.getByText(SAY['de-DE'])).toBeTruthy();
    expect(screen.queryByText(SAY['en-US'])).toBeNull();
    cleanup();
    draw('online', 'de-DE');
    expect(screen.queryByRole('switch', { name: /Told about the review e-mail/ })).toBeNull();
    expect(screen.queryByText(SAY['de-DE'])).toBeNull();
  });

  it('comes and goes as the other field changes', () => {
    draw('online');
    expect(screen.queryByRole('switch', { name: /Told about the review e-mail/ })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: /desk/i }));
    expect(screen.getByRole('switch', { name: /Told about the review e-mail/ })).toBeTruthy();
    expect(screen.getByText(SAY['en-US'])).toBeTruthy();
  });
});
