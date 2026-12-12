// SPDX-License-Identifier: MIT
/**
 * LOOK DATA HELPERS every app's theme layer shares: the corners as radius
 * tokens, the faces a look allows, and the order of a home page's sections.
 * The data itself (which looks, which faces, which sections) stays in each
 * app; these read it the same way everywhere.
 *
 * Pure.
 */

/** The corners an owner may choose. */
export const SHAPES = ['square', 'soft', 'round'] as const;
export type Shape = (typeof SHAPES)[number];

/** The radius tokens a shape sets. */
export type ShapeRadii = Readonly<Record<'--radius-card' | '--radius-control' | '--radius-chip' | '--radius-pill' | '--radius-block', string>>;

/**
 * Each shape as the radius tokens: a card, a control, a chip, a pill, and a
 * box that is no control (the control's corner, at most 14px: a round shape's
 * pill controls never make a box an ellipse).
 */
export const SHAPE_RADII: Readonly<Record<Shape, ShapeRadii>> = {
  square: { '--radius-card': '2px', '--radius-control': '2px', '--radius-chip': '2px', '--radius-pill': '2px', '--radius-block': '2px' },
  soft: { '--radius-card': '12px', '--radius-control': '10px', '--radius-chip': '8px', '--radius-pill': '999px', '--radius-block': '10px' },
  round: { '--radius-card': '24px', '--radius-control': '999px', '--radius-chip': '999px', '--radius-pill': '999px', '--radius-block': '14px' },
};

export const isShape = (value: unknown): value is Shape => typeof value === 'string' && (SHAPES as readonly string[]).includes(value);

/** Every face an app knows, by id: its stack, and whether it is a script face (only ever a heading). */
export type FaceCatalogue = Readonly<Record<string, { stack: string; script?: boolean }>>;

/**
 * A face the look allows for headings or for text, by id; null for any other,
 * for an id the catalogue doesn't hold, and for a script face as text.
 */
export function allowedFace(faces: { heading: readonly string[]; text: readonly string[] }, use: 'heading' | 'text', face: string | null | undefined, catalogue: FaceCatalogue): string | null {
  if (typeof face !== 'string' || !Object.hasOwn(catalogue, face)) return null;
  if (use === 'text' && catalogue[face]?.script === true) return null;
  return faces[use].includes(face) ? face : null;
}

/** One home section as the owner ordered it. */
export interface SectionRow {
  section: string;
  shown: boolean;
}

/**
 * Every section of `ids` once, in the owner's order, each shown or not; the
 * ones the owner never placed come after, shown, in the app's order. Rows
 * naming no section of `ids`, and repeats, are left out.
 */
export function sectionOrder<Id extends string>(ids: readonly Id[], order: readonly SectionRow[] | null | undefined): { section: Id; shown: boolean }[] {
  const out: { section: Id; shown: boolean }[] = [];
  const known = (value: string): value is Id => (ids as readonly string[]).includes(value);
  for (const row of order ?? []) if (known(row.section) && !out.some((o) => o.section === row.section)) out.push({ section: row.section, shown: row.shown });
  for (const section of ids) if (!out.some((o) => o.section === section)) out.push({ section, shown: true });
  return out;
}

/** The sections a home page draws, top to bottom. */
export function sectionsShown<Id extends string>(ids: readonly Id[], order: readonly SectionRow[] | null | undefined): Id[] {
  return sectionOrder(ids, order)
    .filter((row) => row.shown)
    .map((row) => row.section);
}
