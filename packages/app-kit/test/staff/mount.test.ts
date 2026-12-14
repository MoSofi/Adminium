// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import { configBase, mountBase, mountKey, mountSuffix } from '../../src/staff/index.js';

const BAKED = '/apps/ordering/customer/';
const at = (pathname: string, baked = BAKED) => mountKey('online-ordering-cart', mountBase(baked, pathname));

describe('a storage key per install', () => {
  it('keeps the old key on the bare mount, so what people hold survives an update', () => {
    expect(at('/apps/ordering/customer/')).toBe('online-ordering-cart');
    expect(at('/apps/ordering/customer/track/abc')).toBe('online-ordering-cart');
  });

  it("gives a later install's mount its own key, deep links included", () => {
    expect(at('/apps/ordering/kiln/customer/')).toBe('online-ordering-cart:kiln');
    expect(at('/apps/ordering/kiln/customer/track/abc')).toBe('online-ordering-cart:kiln');
    expect(at('/apps/ordering/harbour/customer/')).not.toBe(at('/apps/ordering/kiln/customer/'));
  });

  it('keeps the bare key on a mapped domain, which is its own origin', () => {
    expect(configBase(BAKED, '/track/abc')).toBe('/');
    expect(at('/track/abc')).toBe('online-ordering-cart');
  });

  it('keeps the bare key for the demo and a standalone build', () => {
    expect(at('/demo/online-ordering/app/', '/demo/online-ordering/app/')).toBe('online-ordering-cart');
    expect(at('/', '/')).toBe('online-ordering-cart');
    expect(mountSuffix('/')).toBe('');
  });

  it("finds the same install as configBase, on every kind of path", () => {
    const paths = [
      '/', '/track/abc', '/apps/ordering/customer/', '/apps/ordering/customer/track/abc',
      '/apps/ordering/customer/customer', '/apps/ordering/kiln/customer/', '/apps/ordering/kiln/customer/track/abc',
      '/apps/ordering/staff/customer/', '/apps/ordering/kiln/staff/', '/apps/other/kiln/customer/', '/apps/ordering/kiln',
    ];
    for (const baked of [BAKED, '/apps/ordering/staff/', '/demo/online-ordering/app/', '/']) {
      for (const path of paths) {
        expect(mountSuffix(mountBase(baked, path)), `${baked} at ${path}`).toBe(mountSuffix(configBase(baked, path)));
      }
    }
  });
});
