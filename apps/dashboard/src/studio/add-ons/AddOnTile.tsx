// SPDX-License-Identifier: MIT
/**
 * An add-on's tile: its logo, a cut-paper drawing of what it does on its own
 * pale tile (`logos/<key>.webp`, the pictures the website shows). They ship
 * with the dashboard, so a server that never goes online has them too, and
 * nothing is asked of any other address.
 *
 * None is, or is like, the logo or the colours of the company an add-on
 * connects to. An add-on without a drawing (a new or an uploaded one) keeps
 * the letters the list carries, else the generic glyph.
 */
import { Blocks } from 'lucide-react';

import { CatalogTile } from '../marketplace-card.js';

const FILES = import.meta.glob<string>('./logos/*.webp', { eager: true, query: '?url&no-inline', import: 'default' });
const LOGOS = new Map(Object.entries(FILES).map(([path, url]) => [path.slice('./logos/'.length, -'.webp'.length), url]));

/** The address of an add-on's logo, or null while it has none. */
export const addOnLogo = (key: string): string | null => LOGOS.get(key) ?? null;

export function AddOnTile({ addOnKey, monogram }: { addOnKey: string; monogram?: string | null | undefined }) {
  const logo = addOnLogo(addOnKey);
  // Decorative: the add-on's name is always beside it.
  if (logo !== null) return <img src={logo} alt="" width={44} height={44} className="size-11 shrink-0 rounded-[12px]" />;
  return <CatalogTile monogram={monogram} fallback={<Blocks />} size="lg" />;
}
