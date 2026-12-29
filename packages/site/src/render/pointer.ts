// SPDX-License-Identifier: MIT
/**
 * THE POINTER'S PLACE, for the nodes that move with it (`motion.pointer`):
 * two numbers from -1 to 1, the middle of the window 0, written on those
 * nodes alone as `--site-pointer-x` and `--site-pointer-y`. How far a node
 * goes is the stylesheet's. The numbers run after the pointer slowly and
 * come to rest; nothing runs while it is still.
 *
 * A visitor without a pointer (a phone) or who asks for less motion gets
 * none. Called by the page that shows the site, never by the renderer.
 */
const NODES = '[class*="m-pointer-"]';
/** The share of the way left that a frame goes. */
const EASE = 0.07;

/** Follows the pointer for the site drawn in `root`; what it gives back stops it. */
export function followPointer(root: HTMLElement): () => void {
  const asks = (query: string) => typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
  if (!asks('(hover: hover) and (pointer: fine)') || asks('(prefers-reduced-motion: reduce)')) return () => {};
  const to = { x: 0, y: 0 };
  const now = { x: 0, y: 0 };
  let frame = 0;
  const step = () => {
    now.x += (to.x - now.x) * EASE;
    now.y += (to.y - now.y) * EASE;
    const there = Math.abs(to.x - now.x) + Math.abs(to.y - now.y) < 0.002;
    for (const node of root.querySelectorAll<HTMLElement>(NODES)) {
      node.style.setProperty('--site-pointer-x', now.x.toFixed(4));
      node.style.setProperty('--site-pointer-y', now.y.toFixed(4));
    }
    frame = there ? 0 : requestAnimationFrame(step);
  };
  const go = (x: number, y: number) => {
    to.x = x;
    to.y = y;
    if (frame === 0) frame = requestAnimationFrame(step);
  };
  const move = (event: PointerEvent) => event.pointerType === 'mouse' && go((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1);
  const leave = () => go(0, 0);
  window.addEventListener('pointermove', move, { passive: true });
  document.documentElement.addEventListener('pointerleave', leave);
  return () => {
    window.removeEventListener('pointermove', move);
    document.documentElement.removeEventListener('pointerleave', leave);
    cancelAnimationFrame(frame);
  };
}
