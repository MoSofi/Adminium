// SPDX-License-Identifier: AGPL-3.0-only
/** Tracking's arithmetic: the strip, the Custom card, the update card, the sentence's comparison, the parts. */
import { describe, expect, it } from 'vitest';

import { presetOf, withPreset } from '../../../tracking/trackingApi.js';
import { sampleCustom, sampleTracking, sampleUpdated } from '../../../tracking/trackingSamples.js';
import { askingBefore, customDiff, newMeasuresWaiting, partOf, sentenceMatches, summaryOf } from './trackingModel.js';

describe('the strip', () => {
  it('counts what is on, what asks first, the longest keeping, the rules and the places with values of their own', () => {
    expect(summaryOf(sampleCustom().tracking, sampleCustom().lowerings)).toEqual({ preset: 'custom', measures: 7, asksFirst: 2, keptUpTo: 13, regions: 2, ownPlaces: 1 });
    expect(summaryOf(sampleTracking([]))).toEqual({ preset: 'off', measures: 0, asksFirst: 0, keptUpTo: 0, regions: 0, ownPlaces: 0 });
  });
});

describe('the presets', () => {
  it('reads the old Per visitor as Per visitor, and a preset keeps "since" for what stays on', () => {
    expect(presetOf(sampleUpdated().tracking.signals)).toBe('perVisitor');
    const held = sampleUpdated().tracking;
    const next = withPreset(held, 'counts', 99);
    expect(next.signals.views.since).toBe(held.signals.views.since);
    expect(next.signals.visitors).toMatchObject({ on: true, since: 99 });
    expect(next.signals.perVisitor.on).toBe(false);
  });

  it('names Custom by the largest preset it holds and what it adds', () => {
    expect(customDiff(sampleCustom().tracking)).toEqual({ base: 'perVisitor', plus: ['visitors', 'source', 'campaign', 'country', 'measure'] });
    expect(customDiff(sampleTracking(['visitors']))).toEqual({ base: 'off', plus: ['visitors'] });
  });

  it('shows the update card only while none of the new measures was ever on', () => {
    expect(newMeasuresWaiting(sampleUpdated().tracking)).toBe(true);
    expect(newMeasuresWaiting(sampleCustom().tracking)).toBe(false);
    const turnedOff = sampleUpdated().tracking;
    turnedOff.signals.country.since = 5;
    expect(newMeasuresWaiting(turnedOff)).toBe(false);
  });
});

describe('a lowering', () => {
  it('replaces the asking of its region, its place, or the server', () => {
    const tracking = sampleCustom().tracking;
    const base = { key: 'k', sentence: '', changed: null, signal: 'measure' as const, to: 'none' as const };
    expect(askingBefore(tracking, { ...base, door: null, region: 'UK and Switzerland' })).toBe('yes');
    expect(askingBefore(tracking, { ...base, door: null, region: 'EU and EEA' })).toBe('notice');
    expect(askingBefore(tracking, { ...base, door: 'pages', region: null })).toBe('notice');
    expect(askingBefore(tracking, { ...base, signal: null, door: null, region: null })).toBeNull();
  });

  it('matches the sentence as the server does: case, spaces, curly quotes and a last full stop aside', () => {
    const sentence = 'Count it in the region “Everyone else”. I am the controller’s.';
    expect(sentenceMatches('count it in the region “everyone else”. i am the   controller\'s', sentence)).toBe(true);
    expect(sentenceMatches('Count it.', sentence)).toBe(false);
    // In the other languages, as people type them.
    expect(sentenceMatches('Compter dans la région "Amériques"', 'Compter dans la région « Amériques ».')).toBe(true);
    expect(sentenceMatches('Zählen in der Region "Amerika"', 'Zählen in der Region „Amerika“.')).toBe(true);
    expect(sentenceMatches('خارج سويسرا, احسب النقرات.', 'خارج سويسرا، احسب النقرات.')).toBe(true);
    expect(sentenceMatches('在瑞士以外,统计你的网站Marrow Lane上的点击.', '在瑞士以外，统计你的网站 Marrow Lane 上的点击。')).toBe(true);
    expect(sentenceMatches('在瑞士以外，统计点击。', '在瑞士以外，统计你的网站 Marrow Lane 上的点击。')).toBe(false);
  });
});

describe('the parts', () => {
  it('opens Presets for an address it does not know', () => {
    expect(partOf('keeping')).toBe('keeping');
    expect(partOf('nope')).toBe('presets');
    expect(partOf(undefined)).toBe('presets');
  });
});
