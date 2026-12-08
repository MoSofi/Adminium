// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A site's pictures and faces as its page asks for them, all through its own
 * door (`routes/sites-door/media.ts`): a picture by its spot, a row's picture
 * by its entry, row, column and file, a face by its file name. Nothing else is
 * ever asked for: a value that is not a file id draws no picture.
 */
import type { SiteTheme } from '@adminium/site';
import type { SiteRow } from '@adminium/site/render';

const door = (app: string): string => `/x/sites/api/${encodeURIComponent(app)}`;

/** A picture the published copy names, by its spot. */
export function spotSrc(app: string, spot: string): string {
  return `${door(app)}/pictures/${encodeURIComponent(spot)}`;
}

/** A row's picture, through the entry that shows it; null for a value that names no file, or a row with no id of its own. */
export function rowPictureSrc(app: string, entry: string, row: SiteRow, column: string): string | null {
  const value = row.values[column];
  if (typeof value !== 'string' || !/^file_[0-9A-Za-z]{1,60}$/.test(value) || row.id.startsWith('#')) return null;
  return `${door(app)}/pictures/${encodeURIComponent(entry)}/${encodeURIComponent(row.id)}/${encodeURIComponent(column)}/${encodeURIComponent(value)}`;
}

/** A face's file, as the server names it: "Playfair Display", 700, italic → `playfair-display-700-italic.woff2`. */
export function fontFileOf(family: string, weight: number, italic: boolean): string {
  return `${family.trim().toLowerCase().replace(/\s+/g, '-')}-${String(weight)}${italic ? '-italic' : ''}.woff2`;
}

/** Every face file the theme lists, with what it draws. */
export function siteFaces(app: string, theme: Pick<SiteTheme, 'fonts'>): { family: string; weight: number; style: 'normal' | 'italic'; url: string }[] {
  return theme.fonts.faces.flatMap((face) =>
    [false, ...(face.italic === true ? [true] : [])].flatMap((italic) =>
      face.weights.map((weight) => ({
        family: face.family,
        weight,
        style: italic ? ('italic' as const) : ('normal' as const),
        url: `/x/sites/fonts/${encodeURIComponent(app)}/${fontFileOf(face.family, weight, italic)}`,
      })),
    ),
  );
}

/** Load the theme's faces into the page (no stylesheet is written: the page's policy allows none). A face that does not load falls back. */
export function loadSiteFonts(app: string, theme: Pick<SiteTheme, 'fonts'>): void {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined' || !('fonts' in document)) return;
  for (const face of siteFaces(app, theme)) {
    const loaded = new FontFace(face.family, `url("${face.url}") format("woff2")`, { weight: String(face.weight), style: face.style, display: 'swap' });
    document.fonts.add(loaded);
    void loaded.load().catch(() => undefined);
  }
}
