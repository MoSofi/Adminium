// SPDX-License-Identifier: MIT
/**
 * A SKIN, READ ON A DRAWN PAGE: what only the browser can tell.
 *
 * `reviewSkin` reads a package's files; this reads a page wearing it, slot by
 * slot (`[data-kit-slot]`):
 *  - every host the skin placed: readable where it stands (drawn, 24 px,
 *    inside its slot, 4.5:1) and with nothing painted over its words;
 *  - every piece of text in a slot, the skin's own words and the app's props
 *    alike: shown (not `display: none`, not sized to nothing, not a 0 or
 *    tiny font), not covered, and readable on its ground (4.5:1, 3:1 for
 *    large text). A price shown without its note fails here like any word.
 *
 * Browser only, no Node module: it is in `./testing/dom` and its one-file
 * build, and `reviewRendered` (in `./testing`) runs it on a Playwright page
 * beside an ink check and axe.
 */
import { coveredWords, hostReadable, HOST_TEXT_CONTRAST, readCssColor, groundOf } from './reads.js';
import type { FindingLevel, ReviewFinding, ReviewProfile } from './review.js';
import { contrast, rgbToHex } from './tokens.js';

/** The smallest font a shopper is expected to read, in CSS pixels. */
export const MIN_TEXT_PX = 9;
/** Text at least this large (or bold at 18.66 px) needs only 3:1. */
export const LARGE_TEXT_PX = 24;

const TEXT_NODE = 3;

function large(style: CSSStyleDeclaration): boolean {
  const size = Number.parseFloat(style.fontSize);
  const weight = Number.parseInt(style.fontWeight, 10);
  return size >= LARGE_TEXT_PX || (size >= 18.66 && weight >= 700);
}

function snippet(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > 40 ? `${t.slice(0, 39)}…` : t;
}

/** The contrast of an element's own words on its ground, or null when it can't be measured. */
export function ownContrast(element: Element): number | null {
  const view = element.ownerDocument.defaultView;
  const color = readCssColor(view?.getComputedStyle(element).color ?? '', element.ownerDocument);
  const ground = color === null ? null : groundOf(element);
  if (color === null || ground === null) return null;
  const a = color[3];
  const words: [number, number, number] = [color[0] * a + ground[0] * (1 - a), color[1] * a + ground[1] * (1 - a), color[2] * a + ground[2] * (1 - a)];
  return contrast(rgbToHex(words), rgbToHex(ground));
}

/** Why a shopper can't see an element's words, or null when they can. */
export function hiddenWhy(element: Element): string | null {
  const view = element.ownerDocument.defaultView;
  if (view === null) return null;
  if (typeof element.checkVisibility === 'function' && !element.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })) return 'is not drawn';
  const style = view.getComputedStyle(element);
  const size = Number.parseFloat(style.fontSize);
  if (Number.isFinite(size) && size < MIN_TEXT_PX) return `is ${String(size)} px high`;
  const rect = element.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return 'takes no room';
  // Clipped away by a box with no room for it.
  for (let at: Element | null = element.parentElement; at !== null && !at.hasAttribute('data-kit-slot'); at = at.parentElement) {
    const s = view.getComputedStyle(at);
    if (s.overflow !== 'visible' || s.overflowX !== 'visible' || s.overflowY !== 'visible') {
      const box = at.getBoundingClientRect();
      if (box.width < 1 || box.height < 1) return 'sits in a box with no room';
      if (rect.right <= box.left || rect.left >= box.right || rect.bottom <= box.top || rect.top >= box.bottom) return 'is clipped out of its box';
    }
  }
  return null;
}

/**
 * The hosts that stand in for each other, per slot: the contract's `requiredHosts` groups. An app may draw
 * one of a group only at some widths (a menu button on a phone, the nav on a desktop), hiding the other with
 * its own CSS.
 */
export type HostStandIns = Readonly<Record<string, readonly (readonly string[])[]>>;

/** Whether a host is out of the page: not drawn, or drawn with no room at all. */
function takesNoRoom(host: HTMLElement): boolean {
  if (!host.checkVisibility({ opacityProperty: false, visibilityProperty: true })) return true;
  const rect = host.getBoundingClientRect();
  return rect.width < 1 || rect.height < 1;
}

/** Whether another host of a group `name` is in reads in `frame`. */
function standsInFor(frame: HTMLElement, box: DOMRect, name: string, groups: readonly (readonly string[])[]): boolean {
  const others = new Set(groups.filter((g) => g.includes(name)).flat().filter((n) => n !== name));
  for (const other of Array.from(frame.querySelectorAll<HTMLElement>('[data-kit-host]'))) {
    if (other.closest('[data-kit-slot]') !== frame || !others.has(other.getAttribute('data-kit-host') ?? '')) continue;
    if (!other.hasAttribute('data-kit-host-off') && hostReadable(other, box)) return true;
  }
  return false;
}

/**
 * Every reason a drawn page's skin fails a shopper, slot by slot. With `standIns`, a host that takes no room
 * counts as off where another host of its group reads in the same slot: the app shows that one at this width.
 */
export function renderedProblems(root: Document | Element, profile: ReviewProfile = 'catalog', standIns: HostStandIns = {}): ReviewFinding[] {
  const strict: FindingLevel = profile === 'catalog' ? 'must-fix' : 'should-fix';
  const out: ReviewFinding[] = [];
  const scope = 'documentElement' in root ? root.documentElement : root;
  // What the CSS filter left out of the skin this page wears: a rule the maker wrote that no shopper sees.
  const leftOut = (scope.ownerDocument as unknown as Record<symbol, unknown>)[Symbol.for('adminium.skin.cssLeftOut')];
  if (Array.isArray(leftOut)) {
    for (const one of leftOut.slice(0, 30) as { slot?: unknown; where?: unknown; property?: unknown; reason?: unknown }[]) {
      const where = `css › slot ${String(one.slot ?? '?')} › ${String(one.where ?? '')}${one.property === undefined ? '' : ` › ${String(one.property)}`}`;
      out.push({ level: 'must-fix', code: 'css-left-out', where, words: `this browser leaves it out of the skin: ${String(one.reason ?? '')}. Rewrite it as the kit keeps it, or take it out` });
    }
  }
  for (const frame of Array.from(scope.querySelectorAll<HTMLElement>('[data-kit-slot]'))) {
    const slot = frame.getAttribute('data-kit-slot') ?? '?';
    const box = frame.getBoundingClientRect();
    const hosts = Array.from(frame.querySelectorAll<HTMLElement>('[data-kit-host]')).filter((h) => h.closest('[data-kit-slot]') === frame);
    for (const host of hosts) {
      const name = host.getAttribute('data-kit-host') ?? '?';
      const where = `slot ${slot} › host ${name}`;
      const covered = host.hasAttribute('data-kit-host-off') ? [] : coveredWords(host);
      if (covered.length > 0) out.push({ level: strict, code: 'host-covered', where, words: `something the skin draws covers "${snippet(covered[0] ?? '')}": the app's own control must show whole` });
      else if (!hostReadable(host, box) && !(takesNoRoom(host) && standsInFor(frame, box, name, standIns[slot] ?? []))) out.push({ level: strict, code: 'host-unreadable', where, words: `doesn't read where the skin put it (drawn, ${String(24)} px, inside its slot, ${String(HOST_TEXT_CONTRAST)}:1): the app draws its own instead` });
    }
    const doc = frame.ownerDocument;
    const walker = doc.createTreeWalker(frame, 4);
    const owners = new Set<Element>();
    for (let node = walker.nextNode(); node !== null && owners.size < 200; node = walker.nextNode()) {
      if (node.nodeType !== TEXT_NODE || (node.textContent ?? '').trim() === '') continue;
      const owner = node.parentElement;
      if (owner === null || owner.closest('[data-kit-host]') !== null || owner.closest('[data-kit-slot]') !== frame) continue;
      if (owner.closest('[aria-hidden="true"]') !== null) continue;
      owners.add(owner);
    }
    for (const owner of owners) {
      const words = snippet(Array.from(owner.childNodes).filter((n) => n.nodeType === TEXT_NODE).map((n) => n.textContent ?? '').join(' '));
      const where = `slot ${slot} › "${words}"`;
      const why = hiddenWhy(owner);
      if (why !== null) {
        out.push({ level: strict, code: 'words-hidden', where, words: `${why}: every word a slot is given must show (a price with its note, a name with its line)` });
        continue;
      }
      if (coveredWords(owner).length > 0) {
        out.push({ level: strict, code: 'words-covered', where, words: 'something the skin draws covers it' });
        continue;
      }
      const ratio = ownContrast(owner);
      const view = owner.ownerDocument.defaultView;
      const need = view !== null && large(view.getComputedStyle(owner)) ? 3 : 4.5;
      if (ratio !== null && ratio < need) out.push({ level: strict, code: 'words-contrast', where, words: `reads at ${ratio.toFixed(2)}:1 on its ground; it needs ${String(need)}:1` });
    }
  }
  return out;
}
