// SPDX-License-Identifier: MIT
/**
 * THE ASSISTANT'S BUTTON MAKES ROOM FOR A BAR AT THE PAGE'S FOOT.
 *
 * The button stands in the bottom inline-end corner, and on a phone that is
 * where an app's own menu has its last entry: a press on it opened the
 * assistant instead. The page is the app's, not ours, so nothing is asked of
 * it: what stands under the button is measured, and the button moves up to
 * stand above it.
 *
 * WHAT COUNTS AS A BAR. A wide, low box across the foot that does not scroll
 * away: stuck or fixed there, or the last row of a page that is exactly as
 * tall as the window. And only one with something to press under the button:
 * a bar that keeps the corner free has made the room itself.
 *
 * MEASURED, NOT A BREAKPOINT, so it holds at every width, in both directions
 * of writing and with a phone's safe area: all of that is in the boxes. An
 * app shown in a frame of the same origin is looked into; another origin's
 * page tells nobody what it draws, and the button stays where it was.
 *
 * No imports: the script on an app's own address carries this too
 * (`staff/loader.ts`).
 */

/** Between the button and the bar it stands above. */
const GAP = 12;
/** A higher box is a sheet or a page, not a bar. */
const BAR_MAX = 200;
/** A bar runs across at least this share of the window. */
const BAR_SHARE = 0.5;
/** How long the page must be quiet before it is measured again. */
const QUIET = 120;
/** …and how long a page that is never quiet waits at most. */
const LATEST = 480;

const PRESSABLE = 'a[href], button, input, select, textarea, summary, label, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [tabindex]:not([tabindex="-1"])';

/** A box in the coordinates of the window the button is in. */
interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const meets = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

const scrolls = (element: Element, style: CSSStyleDeclaration): boolean => /auto|scroll|overlay/.test(style.overflowY) && element.scrollHeight > element.clientHeight + 1;

/** The bar `from` belongs to, looking outwards; null when it stands in none. */
function barOf(from: Element, view: Window, spot: Box): Box | null {
  const page = view.document.documentElement;
  const still = page.scrollHeight <= view.innerHeight + 1;
  let scrolled = false;
  let bar: Element | null = null;
  for (let element: Element | null = from; element !== null && element !== page && element !== view.document.body; element = element.parentElement) {
    const style = view.getComputedStyle(element);
    const box = element.getBoundingClientRect();
    const held = style.position === 'fixed' || style.position === 'sticky';
    if (box.height <= BAR_MAX && box.width >= view.innerWidth * BAR_SHARE && box.bottom >= spot.bottom && (held || (still && !scrolled))) bar = element;
    // What scrolls inside this box only passes by.
    if (scrolls(element, style)) scrolled = true;
    if (style.position === 'fixed') break;
  }
  if (bar === null) return null;
  const pressable = [bar, ...bar.querySelectorAll(PRESSABLE)].some((one) => one.matches(PRESSABLE) && meets(one.getBoundingClientRect(), spot));
  return pressable ? bar.getBoundingClientRect() : null;
}

/** The document of a frame, when it is ours to look into. */
function inside(frame: HTMLIFrameElement): Window | null {
  try {
    return frame.contentDocument === null ? null : frame.contentWindow;
  } catch {
    return null;
  }
}

/** The top of the bar under `spot`, in `view`'s own coordinates, or null. `seen` hears of every window looked into. */
function barTop(view: Window, spot: Box, own: (element: Element) => boolean, seen: (view: Window) => void): number | null {
  seen(view);
  // A document nothing lays out (a unit test's) has nothing under a point.
  if (!('elementsFromPoint' in view.document)) return null;
  const [x1, x2, y1, y2] = [spot.left + 1, spot.right - 1, spot.top + 1, spot.bottom - 1];
  const points = [[(x1 + x2) / 2, (y1 + y2) / 2], [x1, y1], [x2, y1], [x1, y2], [x2, y2]] as const;
  let top: number | null = null;
  const tried = new Set<Element>();
  for (const [x, y] of points) {
    const under = view.document.elementsFromPoint(x, y).find((element) => !own(element));
    if (under === undefined || tried.has(under)) continue;
    tried.add(under);
    let found: number | null = null;
    if (under.tagName === 'IFRAME') {
      const child = inside(under as HTMLIFrameElement);
      const at = under.getBoundingClientRect();
      if (child !== null) {
        const deeper = barTop(child, { left: spot.left - at.left, right: spot.right - at.left, top: spot.top - at.top, bottom: spot.bottom - at.top }, () => false, seen);
        found = deeper === null ? null : deeper + at.top;
      }
    } else found = barOf(under, view, spot)?.top ?? null;
    if (found !== null && (top === null || found < top)) top = found;
  }
  return top;
}

/** How far a button at `rest` must rise to stand above what is at the foot of the page; 0 where it is in nobody's way. */
export function liftOver(view: Window, rest: Box, own: (element: Element) => boolean, seen: (view: Window) => void = () => {}): number {
  let lift = 0;
  // A bar may stand on another: a page's own line to write in, above the menu.
  for (let step = 0; step < 3; step += 1) {
    const spot = { ...rest, top: rest.top - lift, bottom: rest.bottom - lift };
    const top = barTop(view, spot, own, seen);
    if (top === null) return lift;
    lift = Math.ceil(rest.bottom - (top - GAP));
  }
  // Bars up to the middle of the window are not bars: better in the way than lost.
  return lift > view.innerHeight / 2 ? 0 : lift;
}

/**
 * Keeps `button` clear of the bar at the foot: `raise` is told how far it must
 * rise, whenever that changes. Its answer ends the watch.
 */
export function watchFoot(button: HTMLElement, own: (element: Element) => boolean, raise: (lift: number) => void): () => void {
  let lift = 0;
  let timer: number | undefined;
  let waitingSince: number | null = null;
  const watched = new Map<Window, { document: Document; end: () => void }>();

  const measure = (): void => {
    timer = undefined;
    waitingSince = null;
    const box = button.getBoundingClientRect();
    if (box.height === 0) return;
    // Where it would stand with nothing in its way.
    const rest = { left: box.left, right: box.right, top: box.top + lift, bottom: box.bottom + lift };
    const next = liftOver(window, rest, own, watch);
    if (next === lift) return;
    lift = next;
    raise(next);
  };
  const soon = (): void => {
    const now = Date.now();
    waitingSince ??= now;
    if (timer !== undefined) window.clearTimeout(timer);
    timer = window.setTimeout(measure, Math.max(0, Math.min(QUIET, waitingSince + LATEST - now)));
  };
  // A page of the app changes the menu, a sheet covers it, a phone is turned.
  function watch(view: Window): void {
    const { document } = view;
    // A frame that went elsewhere keeps its window and has another document: watched anew.
    if (watched.get(view)?.document === document) return;
    watched.get(view)?.end();
    const observer = new MutationObserver(soon);
    observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'dir', 'open'] });
    // The button itself comes back when the panel closes.
    if (view === window) observer.observe(button, { attributes: true, attributeFilter: ['hidden'] });
    // On the document: the `load` of a frame in it never reaches the window.
    const events = ['scroll', 'load', 'transitionend'] as const;
    for (const event of events) document.addEventListener(event, soon, { capture: true, passive: true });
    view.addEventListener('resize', soon, { passive: true });
    const end = (): void => {
      observer.disconnect();
      for (const event of events) document.removeEventListener(event, soon, { capture: true });
      view.removeEventListener('resize', soon);
      watched.delete(view);
    };
    watched.set(view, { document, end });
  }
  watch(window);
  soon();
  return () => {
    if (timer !== undefined) window.clearTimeout(timer);
    for (const { end } of [...watched.values()]) end();
  };
}
