// SPDX-License-Identifier: AGPL-3.0-only
// @vitest-environment happy-dom
/**
 * `visitor-tiles`: four figures in one card, the visitors one an estimate, nobody-yet said in words, and product
 * views left out said once.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { VisitorTilesWidget, noVisitsYet, visitorTilesRowOf } from './VisitorTiles.js';
import { visitorTilesConfigSchema, visitorTilesDemoData } from './visitor-tiles-config.js';

afterEach(cleanup);

const config = visitorTilesConfigSchema.parse({});
const row = { views: 3870, visitors: 1240, formsSent: 23, productViews: 1512, viewsBefore: 3455, visitorsBefore: 1138, formsSentBefore: 18, productViewsBefore: 1326, leftOut: 0 };
const tile = (name: string) => document.querySelector(`[data-tile="${name}"]`)!;

describe('visitor-tiles', () => {
  it('draws four figures, the visitors one as an estimate, with their change', () => {
    render(<VisitorTilesWidget config={config} data={{ shape: 'record', row, columns: [] }} instanceId="v" onEvent={() => undefined} />);
    expect(tile('views').textContent).toContain('3,870');
    expect(tile('views').textContent).toContain('+12');
    expect(tile('visitors').textContent).toContain('About');
    expect(tile('visitors').textContent).toContain('1,240');
    // Forms sent are few: their change is a count, not a share.
    expect(tile('formsSent').textContent).toContain('+5');
    expect(tile('formsSent').textContent).not.toContain('%');
    expect(tile('productViews').textContent).toContain('1,512');
    expect(document.querySelector('[data-part="held-back"]')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Why an estimate' }));
    expect(document.body.textContent).toContain('counted once a day, without a cookie');
  });

  it('says nobody has come yet rather than four zeros', () => {
    const none = { ...row, views: 0, visitors: null, formsSent: 0, productViews: 0, viewsBefore: 0, visitorsBefore: null, formsSentBefore: 0, productViewsBefore: 0 };
    render(<VisitorTilesWidget config={config} data={{ row: none }} instanceId="v" onEvent={() => undefined} />);
    expect(document.querySelector('[data-widget="visitor-tiles"]')!.getAttribute('data-state')).toBe('none');
    expect(screen.getAllByText('No visits yet')).toHaveLength(4);
    expect(document.body.textContent).not.toContain('0');
  });

  it('shows a dash for visitors with no day estimated, no change without a comparison, and says product views were left out', () => {
    render(<VisitorTilesWidget config={config} data={{ row: { ...row, visitors: null, viewsBefore: null, visitorsBefore: null, formsSentBefore: null, productViewsBefore: null, leftOut: 1 } }} instanceId="v" onEvent={() => undefined} />);
    expect(tile('visitors').textContent).toContain('—');
    expect(tile('visitors').textContent).not.toContain('About');
    expect(tile('views').textContent).not.toContain('%');
    expect(document.querySelector('[data-part="held-back"]')!.textContent).toContain('left out');
  });

  it('reads a row leniently and its demo data has every figure', () => {
    expect(visitorTilesRowOf(null)).toBeNull();
    expect(visitorTilesRowOf({ row: { views: '4' } })!.views).toBe(4);
    expect(noVisitsYet(visitorTilesRowOf(visitorTilesDemoData(3))!)).toBe(false);
  });
});
