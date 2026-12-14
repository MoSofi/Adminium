// SPDX-License-Identifier: MIT
/**
 * `./demo` is the contract file and the document type, nothing more: what an
 * app's demo bridge, its card and its tests import, with no other module
 * reached.
 */
import { describe, expect, it } from 'vitest';

import * as contract from '../../src/demo/demo-types.js';
import * as demo from '../../src/demo/index.js';
import type { DemoDocument, DemoJson } from '../../src/demo/index.js';

describe('./demo', () => {
  it('re-exports every name of the contract, and adds no value of its own', () => {
    expect(Object.keys(demo).sort()).toEqual(Object.keys(contract).sort());
    for (const name of Object.keys(contract)) expect(demo[name as keyof typeof demo], name).toBe(contract[name as keyof typeof contract]);
  });

  it('carries the names the apps import from it', () => {
    for (const name of ['DEMO_PROTOCOL_VERSION', 'DEMO_JSON_VERSION', 'DEMO_LOCALES', 'DEMO_FRAMES', 'DEMO_MESSAGE_PREFIX', 'isDemoMessage', 'demoJsonIssues']) {
      expect(demo, name).toHaveProperty(name);
    }
  });

  it("takes a document with the card's note, a persona's who and a step's icon", () => {
    const all = Object.fromEntries(demo.DEMO_LOCALES.map((l) => [l, 'x']));
    const doc: DemoDocument = {
      v: 1,
      appKey: 'pos',
      base: '/demo/point-of-sale/app/',
      frames: ['tablet'],
      screens: [{ id: 'till', view: 'register', icon: 'receipt', labels: all }],
      personas: [{ id: 'staff', labels: all, who: { labels: all } }],
      clock: { advance: [{ id: '15m', icon: 'clock', labels: all }], reset: true },
      note: { labels: all },
    };
    // A plain contract document is a document too.
    const plain: DemoJson = { v: 1, appKey: 'pos', base: '/demo/point-of-sale/app/', frames: ['tablet'], screens: [] };
    const widened: DemoDocument = plain;
    expect(demo.demoJsonIssues(doc, { appKey: 'pos', dir: 'point-of-sale' })).toEqual([]);
    expect(widened.screens).toEqual([]);
  });
});
