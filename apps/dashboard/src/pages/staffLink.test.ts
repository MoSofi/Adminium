// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import type { AppSection } from '../app/bootstrap.js';
import { lookTargetOf } from './staffLink.js';

const items = (...ids: string[]) => ids.map((id) => ({ id, path: id === 'today' ? '' : id, label: id }));
const section = (staff: AppSection['staff']): Pick<AppSection, 'appKey' | 'staff'> => ({ appKey: 'shop~trade', staff });

describe('where an app’s own looks are picked', () => {
  it('is the staff screen listed as skin or look, where the app is placed', () => {
    expect(lookTargetOf(section({ placement: 'external', url: '/apps/shop/trade/staff/', items: items('today', 'skin'), instances: [] }))).toEqual({ external: true, href: '/apps/shop/trade/staff/skin' });
    expect(lookTargetOf(section({ placement: 'external', url: 'https://desk.example/', items: items('look'), instances: [] }))).toEqual({ external: true, href: 'https://desk.example/look' });
    expect(lookTargetOf(section({ placement: 'internal', items: items('today', 'look') }))).toEqual({ external: false, href: '/a/shop~trade/look' });
  });

  it('is nowhere for an app without one, or for somebody it is not offered to', () => {
    expect(lookTargetOf(section(null))).toBeNull();
    expect(lookTargetOf(section({ placement: 'internal', items: items('today', 'orders') }))).toBeNull();
  });
});
