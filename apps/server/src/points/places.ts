// SPDX-License-Identifier: MIT
/**
 * Whether every `words:` place a package's points name is a word it has.
 *
 * The manifest's own check holds a point's legal text, e-mail and setting to
 * the manifest. A word is in a file beside it (`translations/`), so it is
 * looked up where the whole package is at hand: at install and update, and in
 * `adminium app check`, build and pack. A point that named no word would open
 * Translations on an empty page.
 */
import { pointPlaceOf, pointsSchema, type Points } from '@adminium/manifest';

import { ValidationFailedError } from '../errors.js';
import { TRANSLATIONS_DIR, hasErrors, readTranslationsFolder, type PackageFileReader } from '../translations/folder.js';

export interface PointPlaceProblem {
  /** `points.list.3.where.0` */
  path: string;
  message: string;
}

/** The points a stored manifest carries; null for none, and for a block this server cannot read. */
export function pointsOf(document: unknown): Points | null {
  const written = (document as { points?: unknown } | null)?.points;
  if (written === undefined) return null;
  const read = pointsSchema.safeParse(written);
  return read.success ? read.data : null;
}

/** The `words:` places that lead nowhere. The folder is read only when a point names a word. */
export async function pointPlaceProblems(points: Points | undefined | null, read: PackageFileReader): Promise<PointPlaceProblem[]> {
  const named = (points?.list ?? []).flatMap((point, p) =>
    (point.where ?? []).flatMap((where, w) => {
      const place = pointPlaceOf(where);
      return place?.kind === 'words' ? [{ path: `points.list.${String(p)}.where.${String(w)}`, where, part: place.part, key: place.key }] : [];
    }),
  );
  if (named.length === 0) return [];
  const { folder, problems } = await readTranslationsFolder(read);
  if (folder === null || hasErrors(problems)) {
    const why = folder === null && problems.length === 0 ? `the package has no ${TRANSLATIONS_DIR}/index.json` : `its ${TRANSLATIONS_DIR}/ folder cannot be read`;
    return named.map((one) => ({ path: one.path, message: `"${one.where}" is no word of this package: ${why}` }));
  }
  const english = folder.index.english;
  return named
    .filter((one) => folder.words.get(one.part)?.get(english)?.has(one.key) !== true)
    .map((one) => ({ path: one.path, message: `"${one.where}" is no word of this package: ${TRANSLATIONS_DIR}/${one.part}/${english}.json has no "${one.key}"` }));
}

/** Refuses a package whose points name words it does not have. */
export async function refuseMissingPointPlaces(subject: string, points: Points | undefined | null, read: PackageFileReader): Promise<void> {
  const issues = await pointPlaceProblems(points, read);
  if (issues.length > 0) throw new ValidationFailedError(`The points to check in ${subject} name words the package does not have.`, { reason: 'POINT_PLACE_MISSING', issues });
}
