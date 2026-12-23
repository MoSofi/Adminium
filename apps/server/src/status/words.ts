// SPDX-License-Identifier: MIT
/**
 * A STATUS PAGE IN THE OWNER'S OWN WORDS. What an owner changes of an app's
 * labels in Settings holds on the page its customer reads as well, for the
 * language it was changed in; a draft an AI made and nobody approved does not.
 */
import type { InstalledManifest, MetaDb } from '@adminium/meta';

import { labelEdits, packageScope, withEdit, type LabelEdits } from '../i18n/label-for.js';
import { grantKeyOf } from '../installs/resolve.js';

const isLabels = (value: object): value is Record<string, string> => typeof (value as Record<string, unknown>)['en-US'] === 'string';

function worded<T>(value: T, edits: LabelEdits, locale: string): T {
  if (typeof value !== 'object' || value === null) return value;
  if (Array.isArray(value)) return value.map((one: unknown) => worded(one, edits, locale)) as T;
  if (isLabels(value)) return withEdit(edits, value, locale);
  return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, worded<unknown>(one, edits, locale)])) as T;
}

/** Every label of what a package declares, with the words changed on this server for one language written in. */
export async function inOwnWords<T>(meta: MetaDb, install: InstalledManifest, declared: T, locale: string): Promise<T> {
  const { kind, manifestKey } = install.row;
  if (kind !== 'app' && kind !== 'add-on') return declared;
  const edits = await labelEdits(meta, packageScope(kind, manifestKey), grantKeyOf(install.row), locale, 'public');
  return edits.words.size === 0 ? declared : worded(declared, edits, locale);
}
