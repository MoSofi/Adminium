// SPDX-License-Identifier: AGPL-3.0-only
/** A site page asks its door for its pictures and faces by name only. */
import { describe, expect, it } from 'vitest';

import { fontFileOf, rowPictureSrc, siteFaces, spotSrc } from './media.js';

describe('a site page\'s pictures and faces', () => {
  it('asks for a spot, a row\'s picture and a face through the site\'s own door', () => {
    expect(spotSrc('bakery', 'hero')).toBe('/x/sites/api/bakery/pictures/hero');
    expect(rowPictureSrc('bakery', 'products', { id: '7', values: { photo: 'file_01ARZ3NDEKTSV4RRFFQ69G5FAV' } }, 'photo')).toBe('/x/sites/api/bakery/pictures/products/7/photo/file_01ARZ3NDEKTSV4RRFFQ69G5FAV');
    expect(fontFileOf('Playfair Display', 700, true)).toBe('playfair-display-700-italic.woff2');
    expect(siteFaces('bakery', { fonts: { faces: [{ family: 'Lora', weights: [400, 700], italic: true }], heading: 'Lora', body: 'Lora' } }).map((face) => face.url)).toEqual([
      '/x/sites/fonts/bakery/lora-400.woff2',
      '/x/sites/fonts/bakery/lora-700.woff2',
      '/x/sites/fonts/bakery/lora-400-italic.woff2',
      '/x/sites/fonts/bakery/lora-700-italic.woff2',
    ]);
  });

  it('draws no picture for a value that names no file, or a row with no id of its own', () => {
    for (const value of ['https://elsewhere.example/a.png', '../../site', 42, null]) {
      expect(rowPictureSrc('bakery', 'products', { id: '7', values: { photo: value } }, 'photo')).toBeNull();
    }
    expect(rowPictureSrc('bakery', 'products', { id: '#3', values: { photo: 'file_01ARZ3NDEKTSV4RRFFQ69G5FAV' } }, 'photo')).toBeNull();
  });
});
