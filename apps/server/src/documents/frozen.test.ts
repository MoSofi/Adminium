// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import { completed, completedLetterhead, completedSource, freeze, unfreeze } from './frozen.js';

const MAPPING = {
  name: { ref: 'client_id', column: 'name' },
  street: { ref: 'client_id', column: 'street' },
  town: { ref: 'client_id', column: 'town' },
  phone: { ref: 'client_id', column: 'phone' },
  shipTo: { column: 'ship_to' },
  shipTown: { column: 'ship_town' },
  title: { text: 'Invoice' },
};
const GROUPS = [['street', 'town'], ['shipTo', 'shipTown'], ['title', 'unmapped']];
const source = (client: Record<string, unknown>, row: Record<string, unknown> = {}, lines: Record<string, unknown>[] = []) => ({
  row: { client_id: 1, ship_to: null, ship_town: null, ...row },
  lookups: Object.fromEntries(Object.entries({ name: 'Gamma', street: null, town: null, phone: null, ...client }).map(([key, value]) => [`client_id.${key}`, value])),
  collections: { items: lines },
  currency: null as string | null,
});

describe('what a held document takes from the record as it is now', () => {
  it('fills what was empty, and leaves what was filled', () => {
    const { source: out, parted } = completedSource(source({}), { ...source({ name: 'Delta', street: 'Neuweg 9', town: 'Hamburg', phone: '1' }), currency: 'EUR' }, MAPPING, GROUPS);
    expect(out).toMatchObject({ currency: 'EUR', lookups: { 'client_id.name': 'Gamma', 'client_id.street': 'Neuweg 9', 'client_id.town': 'Hamburg', 'client_id.phone': '1' } });
    expect(parted).toEqual([]);
  });

  it('fills a part of a whole only while the rest says the same', () => {
    const then = source({ street: 'Altweg 1' }, { ship_to: 'Dock 1' });
    const moved = completedSource(then, source({ street: 'Neuweg 9', town: 'Hamburg', phone: '1' }, { ship_to: 'Dock 1', ship_town: 'Kiel' }), MAPPING, GROUPS);
    expect(moved.parted).toEqual(['town']);
    expect(moved.source).toMatchObject({ row: { ship_to: 'Dock 1', ship_town: 'Kiel' }, lookups: { 'client_id.street': 'Altweg 1', 'client_id.town': null, 'client_id.phone': '1' } });
    // More blanks are no other street; a street taken out is.
    expect(completedSource(then, source({ street: ' Altweg  1', town: 'Hamburg' }, { ship_to: 'Dock 1' }), MAPPING, GROUPS).source.lookups['client_id.town']).toBe('Hamburg');
    expect(completedSource(then, source({ street: null, town: 'Hamburg' }, { ship_to: 'Dock 1' }), MAPPING, GROUPS).parted).toEqual(['town']);
  });

  it('takes a part for the same only as a whole and to the letter', () => {
    const address = [['lines', 'postcode', 'town']];
    const parts = (lines: unknown, today: unknown) => completed({ lines, postcode: '', town: '' }, { lines: today, postcode: '20457', town: 'Hamburg' }, address).parted;
    const both = ['postcode', 'town'];
    expect(parts('Weg 1', 'Neuer Weg 1')).toEqual(both);
    expect(parts('Neuer Weg 1', 'Weg 1')).toEqual(both);
    expect(parts('Weg 1', 'Weg 10')).toEqual(both);
    expect(parts('Altweg 1', 'altweg 1')).toEqual(both);
    expect(parts('Hauptstrase 1', 'Hauptstraße 1')).toEqual(both);
    expect(parts('Hof 2\nWeg 1', 'Hof 2 Weg 1')).toEqual(both);
    expect(parts(['Hof 2', 'Weg 1'], ['Weg 1'])).toEqual(both);
    // Blanks at the edges and double ones are no other address.
    expect(parts('Hof 2\nWeg 1', ' Hof  2 \r\n Weg 1 ')).toEqual([]);
    expect(parts(['Weg 1'], ['Weg  1 '])).toEqual([]);
  });

  it('knows an address that was only taken apart into its fields', () => {
    const address = [['lines', 'postcode', 'town', 'country']];
    const today = (then: string | string[], now: Record<string, unknown>) => completed({ lines: then, postcode: '', town: '', country: null }, { postcode: '28195', town: 'Bremen', country: 'DE', ...now }, address);
    const filledIn = { value: { lines: 'Am Markt 1', postcode: '28195', town: 'Bremen', country: 'DE' }, parted: [] };
    expect(today('Am Markt 1\n28195 Bremen', { lines: 'Am Markt 1' })).toEqual(filledIn);
    expect(today('Am Markt 1, 28195 Bremen', { lines: 'Am Markt 1' })).toEqual(filledIn);
    expect(today('28195 Bremen, Am Markt 1', { lines: 'Am Markt 1' })).toEqual(filledIn);
    expect(today('28195 Bremen', { lines: '' }).parted).toEqual([]);
    expect(today(['Am Markt 1', '28195 Bremen'], { lines: ['Am Markt 1'] })).toEqual({ ...filledIn, value: { ...filledIn.value, lines: ['Am Markt 1'] } });
    // A town that stands in the text twice stands in the fields twice.
    expect(today('Bremen Straße 1\n28195 Bremen', { lines: 'Bremen Straße 1' }).parted).toEqual([]);

    const held = (then: string, now: Record<string, unknown>) => {
      expect(today(then, now)).toEqual({ value: { lines: then, postcode: '', town: '', country: null }, parted: ['postcode', 'town', 'country'] });
    };
    held('Bremen Straße 1\n28195 Bremen', { lines: 'Straße 1' });
    held('Straße 1\n28195 Bremen', { lines: 'Bremen Straße 1' });
    // One word more, one fewer, another number, another case, another town.
    held('Weg 1', { lines: 'Neuer Weg 1', postcode: '20457', town: 'Hamburg' });
    held('Am Markt 1, Hof\n28195 Bremen', { lines: 'Am Markt 1' });
    held('Am Markt 1\n28195 Bremen', { lines: 'Am Markt 2' });
    held('Am Markt 1\n28195 Bremen', { lines: 'Am markt 1' });
    held('Am Markt 1\n28195 Bremen', { lines: 'Am Markt 1', postcode: '28199' });
    held('Am Markt 1\n28195 Bremen', { lines: 'Am Markt 1', town: 'Bremen Nord' });
    // The same words in another order are another address.
    held('Weg 1 Hof 2\n28195 Bremen', { lines: 'Hof 1 Weg 2' });
    // A country that the text names, and that another one was put for.
    held('Am Markt 1\n28195 Bremen DE', { lines: 'Am Markt 1', country: 'NL' });
    // Only a country may be new; one the text names has to be the same.
    held('Am Markt 1\n28195', { lines: 'Am Markt 1' });
    held('Am Markt 1\n28195 Bremen NL', { lines: 'Am Markt 1' });
    expect(today('Am Markt 1\n28195 Bremen DE', { lines: 'Am Markt 1' })).toEqual(filledIn);
    // Written on other lines, and in no other field: not taken apart.
    held('Hof 2\nWeg 1', { lines: 'Hof 2, Weg 1' });
    // Two parts that changed are another address.
    expect(completed({ lines: 'Weg 1 Bremen', postcode: '1', town: '' }, { lines: 'Weg 1', postcode: '2', town: 'Bremen' }, address).parted).toEqual(['town', 'country']);

    const { source: out } = completedSource(source({ street: 'Am Markt 1 Bremen' }), source({ street: 'Am Markt 1', town: 'Bremen' }), MAPPING, GROUPS);
    expect(out.lookups).toMatchObject({ 'client_id.street': 'Am Markt 1', 'client_id.town': 'Bremen' });
  });

  it('takes a name that is part of several wholes for the same only in all of them', () => {
    const groups = [['name', 'lines', 'postcode', 'town'], ['name', 'taxId']];
    const none = { name: 'Alt', lines: '', postcode: '', town: '', taxId: '' };
    const address = { lines: 'Am Markt 1', postcode: '28195', town: 'Bremen' };
    expect(completed(none, { name: 'Alt', ...address, taxId: 'T1' }, groups)).toEqual({ value: { name: 'Alt', ...address, taxId: 'T1' }, parted: [] });
    expect(completed(none, { name: 'Neu', ...address, taxId: 'T1' }, groups)).toEqual({ value: none, parted: ['lines', 'postcode', 'town', 'taxId'] });
    // The name never counts as a text that was taken apart, whether or not the other whole misses something.
    for (const taxId of ['', 'T1']) {
      const then = { ...none, name: 'Alt Bremen', taxId };
      expect(completed(then, { name: 'Alt', lines: '', postcode: '', town: 'Bremen', taxId: 'T1' }, groups).value).toEqual(then);
    }
    // The address does, beside a name that stayed.
    expect(completed({ ...none, lines: 'Am Markt 1\n28195 Bremen' }, { name: 'Alt', ...address, taxId: 'T1' }, groups)).toEqual({ value: { name: 'Alt', ...address, taxId: 'T1' }, parted: [] });
    // No text loses a town that another whole keeps from being filled in, in whichever order they are named.
    const crossed = [['lines', 'town'], ['town', 'phone']];
    const then = { lines: 'Weg 1 Bremen', town: '', phone: '1' };
    for (const order of [crossed, [...crossed].reverse()]) expect(completed(then, { lines: 'Weg 1', town: 'Bremen', phone: '2' }, order)).toEqual({ value: then, parted: ['town'] });
  });

  it('reads an account number whatever its groups, and nothing else', () => {
    const parts = (iban: string, today: string) => completed({ iban, bic: '' }, { iban: today, bic: 'B1' }, [['iban', 'bic']]).parted;
    expect(parts('DE89370400440532013000', 'DE89 3704 0044 0532 0130 00')).toEqual([]);
    expect(parts('DE89 3704 0044 0532 0130 00', 'DE89370400440532013000')).toEqual([]);
    expect(parts('DE89370400440532013000', 'DE02 1203 0000 0000 2020 51')).toEqual(['bic']);
    // Not an account number: its check does not fit.
    expect(parts('DE88370400440532013000', 'DE88 3704 0044 0532 0130 00')).toEqual(['bic']);
    expect(parts('Weg 1', 'Weg1')).toEqual(['bic']);
  });

  it('fills nothing across a link that leads to another record', () => {
    const { source: out, parted } = completedSource(source({}), source({ street: 'Neuweg 9', town: 'Hamburg' }, { client_id: 2, ship_to: 'Dock 1' }), MAPPING, GROUPS);
    expect(out.lookups).toEqual(source({}).lookups);
    expect(out.row['ship_to']).toBe('Dock 1');
    expect(parted.sort()).toEqual(['phone', 'street', 'town']);
    // One that led nowhere may lead somewhere now.
    expect(completedSource(source({}, { client_id: null }), source({ street: 'Neuweg 9' }), MAPPING, GROUPS).source.lookups['client_id.street']).toBe('Neuweg 9');
  });

  it('completes a line by the same line only', () => {
    const then = source({}, {}, [{ id: 1, unit: null }, { id: 2, unit: null }]);
    expect(completedSource(then, source({}, {}, [{ id: 1, unit: 'hour' }, { id: 3, unit: 'kg' }]), MAPPING).source.collections['items']).toEqual([{ id: 1, unit: 'hour' }, { id: 2, unit: null }]);
    expect(completedSource(then, source({}, {}, [{ id: 1, unit: 'hour' }]), MAPPING).source.collections['items']).toEqual([{ id: 1, unit: null }, { id: 2, unit: null }]);
  });

  it('keeps an account and its bank together, and the letterhead with its name', () => {
    const accounts = [['iban', 'bic', 'holder']];
    expect(completed({ iban: 'DE1', bic: '', phone: '' }, { iban: 'DE2', bic: 'B2', phone: '1' }, accounts)).toEqual({ value: { iban: 'DE1', bic: '', phone: '1' }, parted: ['bic', 'holder'] });
    expect(completed({ iban: 'DE1', bic: '' }, { iban: 'DE1', bic: 'B1' }, accounts)).toEqual({ value: { iban: 'DE1', bic: 'B1' }, parted: [] });
    expect(completed({ iban: 'DE1', bic: '' }, { iban: 'DE2', bic: 'B2' })).toEqual({ value: { iban: 'DE1', bic: 'B2' }, parted: [] });
    expect(completedLetterhead({ name: 'Alt', lines: [] }, { name: 'Neu', lines: ['Neuweg 9'], footer: 'x' })).toEqual({ name: 'Alt', lines: [], footer: 'x' });
    expect(completedLetterhead({ name: 'Alt Bremen', lines: [] }, { name: 'Alt', lines: ['Bremen'] })).toEqual({ name: 'Alt Bremen', lines: [] });
    expect(completedLetterhead({ name: 'Alt', lines: [] }, { name: 'Alt', lines: ['Altweg 1'] })).toEqual({ name: 'Alt', lines: ['Altweg 1'] });
  });

  it('reads back what it kept, value for value', () => {
    const at = { v: 1 as const, at: 5, as: 'issued' as const, locale: 'de-DE', source: { day: new Date(5), many: 5n, odd: { $date: 'x' } }, mapping: {}, options: {}, settings: {}, business: {}, words: null, holders: { salt: 'aa', by: { way: ['bb'] }, issued: { to: { column: 'client_id', is: '', held: '' } } } };
    expect(unfreeze(freeze(at))).toEqual(at);
    expect(unfreeze('{')).toBeNull();
  });
});
