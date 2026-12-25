// SPDX-License-Identifier: MIT
// @vitest-environment happy-dom
/**
 * The button rises above a bar at the page's foot, and only then. No layout
 * runs here, so every box and what lies under a point are given by the test;
 * the rule that reads them is the one a browser runs.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { liftOver, watchFoot } from './barAtFoot.js';

const WIDE = 375;
const HIGH = 812;
type Edges = [left: number, top: number, right: number, bottom: number];

/** An element with a box; hit where its box is, later ones on top. */
function put(html: string, boxes: Record<string, Edges>, page = HIGH * 3): void {
  document.body.replaceChildren(...new DOMParser().parseFromString(html, 'text/html').body.children);
  Object.defineProperty(document.documentElement, 'scrollHeight', { value: page, configurable: true });
  Object.defineProperties(window, { innerWidth: { value: WIDE, configurable: true, writable: true }, innerHeight: { value: HIGH, configurable: true, writable: true } });
  const boxed = Object.entries(boxes).map(([id, [left, top, right, bottom]]) => {
    const element = document.getElementById(id)!;
    element.getBoundingClientRect = () => ({ left, top, right, bottom, width: right - left, height: bottom - top, x: left, y: top, toJSON: () => null });
    return element;
  });
  document.elementsFromPoint = (x, y) =>
    boxed
      .filter((element) => {
        const box = element.getBoundingClientRect();
        return x >= box.left && x < box.right && y >= box.top && y < box.bottom;
      })
      .reverse();
}

/** The button at rest: 48 px, 16 px in; in Arabic at the left. */
const rest = { left: WIDE - 64, right: WIDE - 16, top: HIGH - 64, bottom: HIGH - 16 };
const restRtl = { ...rest, left: 16, right: 64 };
const lift = (at = rest) => liftOver(window, at, () => false);

afterEach(() => {
  document.body.replaceChildren();
  document.body.removeAttribute('style');
  vi.useRealTimers();
});

const BAR = '<main id="page"><nav id="bar" style="position: sticky"><a id="first" href="/a">A</a><a id="last" href="/b">B</a></nav></main>';
const bar = (top: number, bottom = HIGH): Record<string, Edges> => ({ page: [0, -400, WIDE, HIGH], bar: [0, top, WIDE, bottom], first: [0, top, 187, bottom], last: [187, top, WIDE, bottom] });

describe('a bar at the foot of the page', () => {
  it('has the button above it, with a gap, whichever way the page is written', () => {
    put(BAR, bar(HIGH - 58));
    // 16 px up already: the bar's 58 and the gap of 12 are 70 from the edge.
    expect(lift()).toBe(54);
    expect(lift(restRtl)).toBe(54);
  });

  it('is as high as it is drawn, a phone`s safe area among it', () => {
    put(BAR, bar(HIGH - 58 - 34));
    // The button's own rest is above the safe area too.
    const safe = { ...rest, top: rest.top - 34, bottom: rest.bottom - 34 };
    expect(lift(safe)).toBe(54);
  });

  it('may be the last row of a page exactly as tall as the window', () => {
    const html = BAR.replace(' style="position: sticky"', '');
    put(html, bar(HIGH - 58), HIGH);
    expect(lift()).toBe(54);
    // The same row at the end of a longer page only passes by.
    put(html, bar(HIGH - 58));
    expect(lift()).toBe(0);
  });

  it('may stand on another bar', () => {
    put(`${BAR}<form id="line" style="position: sticky"><button id="send">Send</button></form>`, { ...bar(HIGH - 60), line: [0, HIGH - 116, WIDE, HIGH - 60], send: [WIDE - 60, HIGH - 116, WIDE, HIGH - 60] });
    expect(lift()).toBe(112);
  });
});

describe('what is no bar in the way', () => {
  it('a bar that keeps the corner free, and a page with none', () => {
    put(BAR, { ...bar(HIGH - 58), first: [0, HIGH - 58, 120, HIGH], last: [120, HIGH - 58, WIDE - 76, HIGH] });
    expect(lift()).toBe(0);
    put('<main id="page"><a id="link" href="/a">A</a></main>', { page: [0, 0, WIDE, HIGH], link: [WIDE - 100, HIGH - 60, WIDE, HIGH - 20] });
    expect(lift()).toBe(0);
  });

  it('a sheet, and a small thing of the page`s own in the corner', () => {
    put(BAR, bar(HIGH - 420));
    expect(lift()).toBe(0);
    put('<button id="add" style="position: fixed">+</button>', { add: [WIDE - 70, HIGH - 70, WIDE - 10, HIGH - 10] });
    expect(lift()).toBe(0);
  });
});

describe('the watch', () => {
  it('tells of a bar that comes and goes, and of nothing after its end', async () => {
    vi.useFakeTimers();
    const button = document.createElement('button');
    let raised = 0;
    button.getBoundingClientRect = () => ({ ...rest, top: rest.top - raised, bottom: rest.bottom - raised, width: 48, height: 48, x: rest.left, y: rest.top, toJSON: () => null });
    const told: number[] = [];
    put(BAR, bar(HIGH - 58));
    const end = watchFoot(button, () => false, (next) => {
      raised = next;
      told.push(next);
    });
    vi.advanceTimersByTime(200);
    expect(told).toEqual([54]);
    window.dispatchEvent(new Event('resize'));
    vi.advanceTimersByTime(200);
    expect(told).toEqual([54]);

    put('<p id="text">wide</p>', { text: [0, 0, WIDE, 40] });
    window.dispatchEvent(new Event('resize'));
    vi.advanceTimersByTime(200);
    expect(told).toEqual([54, 0]);

    end();
    put(BAR, bar(HIGH - 58));
    window.dispatchEvent(new Event('resize'));
    vi.advanceTimersByTime(1000);
    expect(told).toEqual([54, 0]);
  });
});
