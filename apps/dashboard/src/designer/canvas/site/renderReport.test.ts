// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { sampleSite } from '../canvas.fixture.js';
import { contrastRatio, measureFrame } from './renderReport.js';

/** A 1×1 canvas that reads `rgb()`/`rgba()` colours, as a browser's would: what jsdom lacks. */
function fakeInk(): CanvasRenderingContext2D {
  let color = [0, 0, 0, 0];
  let drawn = [0, 0, 0, 0];
  return {
    set fillStyle(value: string) {
      const found = /^rgba?\(([^)]+)\)$/.exec(value.trim());
      if (found === null) return;
      const [r = 0, g = 0, b = 0, a = 1] = found[1]!.split(',').map((one) => Number.parseFloat(one));
      color = [r, g, b, Math.round(a * 255)];
    },
    clearRect: () => {
      drawn = [0, 0, 0, 0];
    },
    fillRect: () => {
      drawn = color;
    },
    getImageData: () => ({ data: Uint8ClampedArray.from(drawn) }),
  } as unknown as CanvasRenderingContext2D;
}

const real = HTMLCanvasElement.prototype.getContext;
beforeEach(() => {
  HTMLCanvasElement.prototype.getContext = (() => fakeInk()) as never;
});
afterEach(() => {
  HTMLCanvasElement.prototype.getContext = real;
  document.body.replaceChildren();
});

/** Puts fixture markup in the page: parsed, never written into the page as HTML. */
function setBody(html: string): void {
  document.body.replaceChildren(...new DOMParser().parseFromString(html, 'text/html').body.childNodes);
}

function tall(el: Element, height: number): void {
  el.getBoundingClientRect = () => ({ x: 0, y: 0, top: 0, left: 0, right: 100, bottom: height, width: 100, height, toJSON: () => null });
}

describe('the render report', () => {
  it('rates contrast as WCAG does', () => {
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 0);
    expect(contrastRatio([119, 119, 119], [255, 255, 255])).toBeCloseTo(4.48, 1);
  });

  it('finds faint words on a plain colour, an empty section, and says nothing over a picture', () => {
    setBody(`
      <div id="root" style="background-color: rgb(255, 255, 255)">
        <section data-node-id="about"><p data-node-id="about-p" style="color: rgb(200, 200, 200)">Faint words</p></section>
        <section data-node-id="contact-s"></section>
        <div style="background-image: url(x.jpg)"><h1 data-node-id="hero-h" style="color: rgb(250, 250, 250)">Over a picture</h1></div>
        <p data-node-id="ftr-text" style="color: rgb(20, 20, 20)">Dark enough</p>
      </div>`);
    const root = document.getElementById('root')!;
    tall(root, 400);
    tall(root.querySelector('[data-node-id="about"]')!, 40);
    tall(root.querySelector('[data-node-id="contact-s"]')!, 0);
    const found = measureFrame(root, sampleSite(), 'phone');
    expect(found.map((one) => [one.code, one.node, one.level])).toEqual([
      ['contrast', 'about-p', 'must-fix'],
      ['empty-section', 'contact-s', 'should-fix'],
    ]);
    expect(found[0]!.words).toBe('The words of the text "about-p" are too faint on their background (contrast 1.7:1, needs 4.5:1).');
    expect(found[1]!.words).toBe('the section "contact-s" draws nothing at the phone width: give it content or take it out.');
  });

  it('keeps at most 60 findings, one per node and kind', () => {
    const empties = Array.from({ length: 70 }, (_, i) => `<section data-node-id="${i % 2 === 0 ? 'about' : 'contact-s'}"></section>`).join('');
    setBody(`<div id="root">${empties}</div>`);
    expect(measureFrame(document.getElementById('root')!, sampleSite(), 'desktop')).toHaveLength(2);
  });
});
